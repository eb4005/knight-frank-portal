import "server-only";
import { listingId, parseFilters, toQuery, type FilterDefaults, type Filters, type Listing } from "@/lib/filters";
import { mandateQuery } from "@/lib/recommend";
import { REGIONS, type RegionId } from "@/lib/taxonomy";
import type { Mandate, User } from "@/lib/types";
import { readings } from "./cache";
import { currenciesIn, geography, isCountCorrection, NO_BOUND, normalise, parseMessage, regionsIn, requestedCount } from "./fallback";
import { toCountries, toFilters, type AiFilters } from "./intent";
import { aiConfigured, chat, type Health, type LlmMessage } from "./llm";
import { relativeChange } from "./numbers";
import { applyOps, FILTER_KEYS, type FilterKey, type FilterOps } from "./operations";
import type { Places } from "./places";
import { UNDERSTAND } from "./prompt";
import { findReference, resolveReference, type Reference } from "./references";
import { hasDetails, isNo, isOnlyDetails, isYes, readDetails } from "./slots";
import { activeList, type ConversationState } from "./state";
import type { ToolCall } from "./tools";
import type { AssistantRequest, AssistantResponse } from "./types";

// Step 1 of a turn: what does the message ask for? The answer is one typed
// tool call (tools.ts), plus anything else the message asked for. The order is
// fixed:
//   1. an answer to a question the assistant asked ("the first one")
//   2. "yes" / "no" / a time for a pending request
//   3. greetings, thanks, "go back to my previous search"
//   4. the AI, given the conversation state
//   5. during an AI outage: the built-in rules
// Steps 1–3 never need the AI and never guess: they match whole messages only.

export type TurnContext = {
  req: AssistantRequest;
  user: User;
  listings: Listing[];
  d: FilterDefaults;
  state: ConversationState;
  /** The active search as filters. */
  prev: Filters;
  places: Places;
  /** Whether the AI failed during this turn (then it isn't asked again). */
  health: Health;
  /** The original message, when this one is the option picked from a question. */
  answering?: string;
};

export type Interpretation = {
  call: ToolCall;
  source: AssistantResponse["source"];
  /** Other requests in the same message, in the investor's words. */
  rest: string[];
  /** The context to carry out the call with (the chosen option replaces "the first one"). */
  ctx: TurnContext;
};

const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening)|hiya)\b[\s!.,]*$/;
/** Courtesy and nothing else: "ok show me hotels" is a request. */
const THANKS = /^(?:(?:thanks?|thank you|cheers|great|perfect|lovely|nice|good|cool|brilliant|excellent|super|wonderful|ok|okay|alright|fine|nothing|got it|that's|that is|that|it|all|everything|for now|for|now|so much|very much|a lot|very|helpful|you|please)[\s!.,]*)+$/;
const CONTACT_WORDS =
  /\b(advis[oe]rs?|call me|a call|the call|my call|phone|ring me|meeting|appointment|viewing|visit|schedul\w*|book(ed|ing)? (a|the|my|in)|speak (to|with)|talk (to|with)|get in touch|contact)\b/;
const SAVED_WORDS = /\b(favou?rite[ds]?|favs?|saved|shortlist(ed)?|bookmarked|my (list|picks))\b/;
const THIS_WORDS = /\bthis( one| property| deal| asset| building| opportunity| investment| scheme)?\b/;
const PROFILE_WORDS =
  /\b(my (investment )?(profile|mandate|criteria|preferences|requirements|strategy)|based on (me|my)|for me|suit(e|s|es)? me|suitable for me|(would|do|can|could) you (suggest|recommend)|recommend(ation)?s?|what should i (buy|invest in|look at))\b/;
/** The verbs that pick a tool for deals already pointed at. */
const COMPARE_VERB = /\bcompare\b/;
const UNSAVE_VERB = /\bunsave\b|\b(remove|delete|take|drop)\b.*\b(favou?rites?|shortlist|saved)\b/;
const SAVE_VERB = /\b(save|bookmark)\b|\b(add|put)\b.*\b(favou?rites?|shortlist)\b|\bfavou?rite (it|this|that)\b/;
const CALL_REQUEST = /\b(arrange|book|schedule|set up|organi[sz]e|request)\b.{0,25}\b(call|meeting|viewing|appointment|visit)\b|\b(speak|talk) (to|with)\b/;
const SIGN_NDA = /\bsign\b.*\bndas?\b|\bunlock (it|this|that|the)\b/;
/** "Go back", "back to my previous search", "undo that": and nothing else. */
const RECALL = /^(?:please |can you |could you |ok |now )*(?:(?:go |take me |switch |get )?back(?: to)?(?: (?:my|the))?(?: (?:previous|last|earlier|prior))?(?: (?:search|results?|one|filters?))?|(?:show )?(?:me )?(?:my|the) (?:previous|last|earlier) (?:search|results?)|undo(?: that| it)?)(?: please| again)*[\s.!?]*$/;

export async function interpret(start: TurnContext): Promise<Interpretation> {
  let ctx = start;
  const question = start.state.question;
  const waiting = start.state.pending?.asked || start.state.favourites?.asked;
  let queued: string[] = [];

  // 1. An answer to the assistant's own question: carry on with that option as the message.
  if (question) {
    const picked = chooseOption(start.req.message, question.options, !waiting);
    if (picked.length) {
      ctx = { ...start, req: { ...start.req, message: picked[0] }, state: { ...start.state, question: undefined }, answering: question.about || undefined };
      queued = picked.slice(1);
    }
  }
  const { req, state, d, health } = ctx;
  const msg = req.message;
  const t = msg.toLowerCase().replace(/[’]/g, "'").trim();
  const done = (call: ToolCall, source: AssistantResponse["source"] = "app", also: string[] = []): Interpretation => ({ call, source, ctx, rest: [...also, ...queued] });

  // 2. Replies to something pending
  if (!ctx.answering) {
    const unclear = question && question.options.length > 1 && !waiting;
    if (isYes(msg)) {
      if (!unclear) return done({ tool: "confirm" });
      if (!aiConfigured()) return done({ tool: "clarify", options: question.options });
    }
    if (isNo(msg)) return done({ tool: "cancel" });
    if (state.pending && isOnlyDetails(msg)) return done({ tool: "contact", details: readDetails(msg), update: true });
  }

  // 3. Small talk, and stepping back
  if (GREETING.test(t)) return done({ tool: "greet" });
  if (THANKS.test(t)) return done({ tool: "thanks" });
  if (RECALL.test(t)) {
    const earlier = state.searches[0];
    return done(earlier ? { tool: "search", filters: parseFilters(new URLSearchParams(earlier), d) } : { tool: "unresolved", problem: "no-earlier", listSize: 0, asked: msg.slice(0, 60) });
  }

  // The deals the message could point at by name: those in play, then the open page.
  const inPlay = new Set([...state.shownIds, ...state.comparedIds, ...(state.focusId ? [state.focusId] : []), ...(req.saved ?? []), ...(req.viewing ? [req.viewing] : [])]);
  const found = findReference(msg, ctx.listings.filter((l) => inPlay.has(listingId(l))));
  // "it need not be just in Europe" describes the property wanted, not a deal on
  // screen; after a question, "the first" may mean an option, so the AI decides.
  const aside = (found?.kind === "focus" && /\bit (need|needn'?t|doesn'?t have to|does not have to|can|could|may|should|must)\b/.test(t)) || (!!question && !ctx.answering && found?.kind === "positions");
  const ref = aside ? null : found;

  // 4. The AI picks the tool. The rules below only run if it is unavailable.
  const asked = requestedCount(msg);
  if (aiConfigured()) {
    const read = await understand(ctx, ref);
    if (read) {
      const call = withOwnWords(read.call, msg, asked, "ai");
      // A complete new search reads the same when it is asked again while its own results are open.
      if (read.remember && call.tool === "search") readings.set(readingKey(ctx, toQuery(call.filters, d)), read.remember);
      return done(call, "ai", otherRequests(msg, call, read.also));
    }
    console.warn("assistant: AI unavailable, answered by the built-in rules");
    health.failed ??= "unreadable answer";
  }
  const { call, source } = byRules(ctx, ref, asked);
  return done(call, source, otherRequests(msg, call, []));
}

/** Which of the assistant's options the message picks: "the first one", "Dubai", "both", "yes" when there is only one. */
function chooseOption(message: string, options: string[], yesCounts: boolean): string[] {
  const words = (s: string): string[] => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const t = words(message).join(" ");
  if (options.length === 1) return (yesCounts && isYes(message)) || /^(next|do that( next| too)?|that( one)?( next| too)?|the (next|other)( one)?)( please)?$/.test(t) ? options : [];
  if (/^(both|all)( of (them|those))?( please)?$/.test(t)) return options;
  const nth = t.match(/^(?:(?:lets |let s )?(?:do|start with|go with|show me|option|number) )?(?:the )?(first|1st|1|one|former|second|2nd|2|two|third|3rd|3|three|last|latter)(?: one| option)?(?: first)?(?: please)?$/)?.[1];
  if (nth) {
    const i = /^(first|1st|1|one|former)$/.test(nth) ? 0 : /^(second|2nd|2|two)$/.test(nth) ? 1 : /^(last|latter)$/.test(nth) ? options.length - 1 : 2;
    return options[i] ? [options[i]] : [];
  }
  // The option itself, or words that only one option has ("the offices").
  const said = words(message).filter((w) => !/^(the|a|an|in|please|one|ones|lets|do|show|me|first|with|go)$/.test(w));
  const hits = said.length ? options.filter((o) => said.every((w) => words(o).includes(w))) : [];
  return hits.length === 1 ? hits : [];
}

/**
 * Requests left over after the first one. The AI lists them; this also catches a
 * call or a save joined on with "and", which must never be dropped. Nothing
 * here is carried out without the investor's go-ahead.
 */
function otherRequests(message: string, call: ToolCall, also: string[]): string[] {
  const kind = (s: string) => (CALL_REQUEST.test(s) ? "contact" : UNSAVE_VERB.test(s) || SAVE_VERB.test(s) ? "save" : COMPARE_VERB.test(s) ? "compare" : "");
  const main = call.tool === "unsave" ? "save" : call.tool;
  const rest = also.filter((s) => kind(s.toLowerCase()) !== main || main === "compare");
  if (call.tool === "clarify") return [];
  const pieces = message.split(/\b(?:and then|and also|and|then|also|plus)\b|[.;]\s/i).map((s) => s.trim());
  for (const piece of pieces.length > 1 ? pieces : []) {
    const k = kind(piece.toLowerCase());
    if (k && k !== main && !/\b(don't|do not|not)\b/i.test(piece) && !rest.some((r) => kind(r.toLowerCase()) === k)) rest.push(piece);
  }
  return rest.slice(0, 3);
}

// ─── The built-in rules (during an AI outage, or with no key) ───────────────

function byRules(ctx: TurnContext, ref: Reference | null, asked: number | undefined): { call: ToolCall; source: AssistantResponse["source"] } {
  const { req, state, d, user, places } = ctx;
  const msg = req.message;
  const t = msg.toLowerCase().trim();
  const app = (call: ToolCall) => ({ call, source: "app" as const });
  const blank = parseFilters(new URLSearchParams(""), d);
  // What the message says on its own, without the conversation.
  const parsedOwn = parseMessage(msg, blank, d, places);
  const own = parsedOwn.filters;
  // A recognised place or deal type (not the whole sentence kept as search words).
  // Geography counts too: "anywhere", "outside Europe" change the search, not point at deals.
  const geo = geography(t);
  const namesScope =
    own.regions.length > 0 || own.assets.length > 0 || own.countries.length > 0 || (!!own.q && !parsedOwn.keywordOnly) || !!own.access || geo.anywhere || geo.excluded.length > 0;
  const favourites = UNSAVE_VERB.test(t) ? "unsave" : SAVE_VERB.test(t) && !COMPARE_VERB.test(t) ? "save" : null;

  if (SIGN_NDA.test(t)) return app({ tool: "nda", id: pointedAt(ref, ctx)[0] });
  // Calls and meetings
  if (CONTACT_WORDS.test(t) && !favourites && !(COMPARE_VERB.test(t) && ref)) {
    const about = contactDeal(ref, state, req, ctx.listings, msg);
    const question = /\bcancel\b/.test(t)
      ? "cancel"
      : /\b(scheduled|booked|confirmed|arranged|sent|status)\b/.test(t) && /\?|\b(is|has|have|did|was|what)\b/.test(t)
        ? "status"
        : /\bwho\b/.test(t) && /\badvis[oe]r\b/.test(t)
          ? "who"
          : undefined;
    const topic = /\b(viewing|visit|tour)\b/.test(t) && about ? "viewing" : "call";
    return app({ tool: "contact", details: { ...readDetails(msg), topic, propertyId: about }, question });
  }
  if (favourites) {
    const r = ref ? resolveReference(ref, state) : null;
    if (r?.problem) return app({ tool: "unresolved", problem: r.problem, listSize: r.listSize, asked: msg.trim().slice(0, 60) });
    return app({ tool: favourites, ids: pointedAt(ref, ctx) });
  }
  // The investor's favourites, and the property page they have open
  if (SAVED_WORDS.test(t)) {
    if (COMPARE_VERB.test(t)) return app({ tool: "compare", ids: req.saved ?? [] });
    return app({ tool: "explain", ids: req.saved ?? [], about: "saved" });
  }
  if (req.viewing && THIS_WORDS.test(t) && !namesScope) return app({ tool: "explain", ids: [req.viewing], about: "this" });

  // "Back to the European ones": the latest earlier search there.
  if (/\b(go |take me )?back to\b/.test(t)) {
    const was = state.searches.map((s) => parseFilters(new URLSearchParams(s), d)).find((f) => !own.regions.length || own.regions.some((r) => f.regions.includes(r)));
    if (was) return app({ tool: "search", filters: was });
  }

  // Deals already in play. A message that names a new region, asset class,
  // country or place is a search instead ("is it possible to see hotels in Dubai?").
  if (ref && !(namesScope && ref.kind !== "named")) {
    const r = resolveReference(ref, state);
    const wantsCompare = COMPARE_VERB.test(t);
    if (r.problem && !(wantsCompare && r.ids.length >= 2)) return app({ tool: "unresolved", problem: r.problem, listSize: r.listSize, asked: msg.trim().slice(0, 60) });
    return app(wantsCompare ? { tool: "compare", ids: r.ids } : { tool: "explain", ids: r.ids, about: "results" });
  }

  // Suggestions from the mandate; a corrected number
  const mandate = user.role === "investor" ? user.mandate : undefined;
  if (mandate && PROFILE_WORDS.test(t) && !(namesScope || own.minYield != null || own.minPrice != null || own.maxPrice != null || own.tenure)) {
    // The mandate is the starting point; "not just Europe" or "outside Europe" changes this search only.
    const p = parseMessage(msg, mandateFilters(mandate, d), d, places);
    return { call: { tool: "search", filters: p.keywordOnly ? mandateFilters(mandate, d) : p.filters, byMandate: true, adjustments: p.adjustments }, source: "fallback" };
  }
  const lastAction = state.lastAction ?? req.lastAction;
  if (asked && req.history.length && isCountCorrection(msg)) {
    const filters = { ...ctx.prev, limit: asked };
    return app(lastAction === "compare" ? { tool: "compare", filters } : { tool: "search", filters });
  }

  // The keyword reader
  const parsed = parseMessage(msg, ctx.prev, d, places);
  const list = activeList(state);
  const call: ToolCall =
    parsed.action === "compare"
      ? { tool: "compare", filters: parsed.filters, adjustments: parsed.adjustments }
      : parsed.action === "answer" && list.length
        ? { tool: "explain", ids: list, about: "results" }
        : { tool: "search", filters: parsed.filters, keywordOnly: parsed.keywordOnly, adjustments: parsed.adjustments };
  return { call: withOwnWords(call, msg, asked, "fallback"), source: "fallback" };
}

/** The deals "it", "the first one" or a name point at; else the deal in focus or the open page. */
function pointedAt(ref: Reference | null, { state, req }: TurnContext): string[] {
  if (ref) return resolveReference(ref, state).ids;
  return state.focusId ? [state.focusId] : req.viewing ? [req.viewing] : [];
}

/** The person's own words win on two things the AI has got wrong: how many
 * deals ("compare 2") and a loosely typed region ("middleeast"). */
function withOwnWords(call: ToolCall, msg: string, asked: number | undefined, source: "ai" | "fallback"): ToolCall {
  if ((call.tool === "search" && !call.byMandate) || (call.tool === "compare" && call.filters)) {
    const f = call.filters!;
    if (asked) f.limit = asked;
    // Not a region the message leaves out or widens beyond ("not just Europe"), nor one a country or city already covers.
    const geo = geography(normalise(msg));
    const named = geo.anywhere ? [] : regionsIn(msg).filter((r) => !geo.excluded.includes(r));
    if (source === "ai" && named.length && !f.regions.length && !f.countries.length) f.regions = named;
  }
  return call;
}

function mandateFilters(m: Mandate, d: FilterDefaults): Filters {
  return { ...parseFilters(new URLSearchParams(mandateQuery(m)), d), sort: "match" };
}

/** The deal a call or viewing is about: one pointed at, the open page, or one named anywhere in the catalogue. */
function contactDeal(ref: Reference | null, s: ConversationState, req: AssistantRequest, listings: Listing[], msg: string) {
  if (ref) {
    const r = resolveReference(ref, s);
    if (r.ids.length === 1) return r.ids[0];
  }
  if (req.viewing && listings.some((l) => listingId(l) === req.viewing)) return req.viewing;
  const t = msg.toLowerCase();
  for (const l of listings) {
    if (l.locked) continue; // never match a confidential name
    const name = l.property.name.toLowerCase();
    const short = name.split(" ").slice(0, 2).join(" ");
    if (t.includes(name) || (short.length > 6 && t.includes(short))) return l.property.id;
  }
  return undefined;
}

// ─── The AI: message + state → tool call ────────────────────────────────────

type Raw = RawOps & { tool?: unknown; action?: unknown; filters?: AiFilters; targets?: unknown; about?: unknown; detail?: unknown; topic?: unknown; question?: unknown; options?: unknown; also?: unknown; back?: unknown };

const readingKey = (ctx: TurnContext, query: string) => JSON.stringify([ctx.user.id, ctx.d, ctx.req.message.toLowerCase().trim(), query]);

async function understand(ctx: TurnContext, ref: Reference | null): Promise<{ call: ToolCall; also: string[]; remember?: string } | null> {
  const { req, d, state, user, places } = ctx;
  const list = activeList(state);
  const byId = new Map(ctx.listings.map((l) => [listingId(l), l]));
  const nameOf = (id: string) => {
    const l = byId.get(id);
    return !l ? "?" : l.locked ? "Off-market deal (details need an NDA)" : l.property.name;
  };
  const mandate = user.role === "investor" ? user.mandate : undefined;

  const key = readingKey(ctx, state.filters);
  const known = state.question || ctx.answering ? undefined : readings.get(key);
  const text = known ?? (await chat(promptFor(ctx, list, nameOf), { job: "fast", json: true, maxTokens: 1200, health: ctx.health }));
  if (!text) return null;
  let raw: Raw;
  try {
    raw = JSON.parse(text);
  } catch {
    console.error("[assistant] could not read the AI's JSON:", text.slice(0, 200));
    return null;
  }
  // "action" is the older name of the same field; "answer" the older name of "explain".
  const name = String(raw.tool ?? raw.action ?? "search");
  const tool = name === "answer" ? "explain" : name;
  // An older-style complete "filters" object is a new search: it gets the same checks.
  if (raw.filters && !raw.set) raw = { ...raw, set: raw.filters, mode: "new" };
  const { ops, notes, base } = readOps(raw, ctx);
  if (process.env.NODE_ENV !== "production" || process.env.ASSISTANT_DEBUG) {
    console.info(`[assistant:ai-ops] ${JSON.stringify({ tool: raw.tool ?? raw.action, mode: raw.mode, set: raw.set, remove: raw.remove, excludeRegions: raw.excludeRegions, anywhere: raw.anywhere, back: raw.back, targets: raw.targets, also: raw.also })}`);
  }
  const apply = (from: Filters) => {
    const r = applyOps(from, ops, d, places);
    return { filters: r.filters, adjustments: [...r.adjustments, ...notes] };
  };
  const also = (Array.isArray(raw.also) ? raw.also : []).map(cleanOption).filter((o): o is string => !!o);
  const analysis = raw.detail === "analysis";

  // Positions are checked against the list the investor sees; anything else is ignored.
  let targets = Array.isArray(raw.targets)
    ? [...new Set(raw.targets.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= list.length).map((n) => list[n - 1]))]
    : [];
  // The app's own reading of "the first two" / "it" backs up missing targets.
  const resolved = ref ? resolveReference(ref, state) : null;
  if (!targets.length && resolved && !resolved.problem) targets = resolved.ids;
  const asked = req.message.trim().slice(0, 60);
  const unresolved = (): ToolCall | null => (resolved?.problem ? { tool: "unresolved", problem: resolved.problem, listSize: resolved.listSize, asked } : null);
  const about = raw.about === "saved" ? "saved" : raw.about === "this" && req.viewing ? "this" : "results";
  const changes = ops.mode === "new" || ops.anywhere || ops.excludeRegions.length + ops.excludeCountries.length + ops.remove.length + Object.keys(ops.set).length > 0;

  const call = ((): ToolCall => {
    switch (tool) {
      case "greet":
      case "thanks":
        return { tool };
      case "nda": {
        const id = targets[0] ?? state.focusId ?? req.viewing;
        return { tool: "nda", id: id && byId.get(id)?.locked ? id : undefined };
      }
      case "mandate": {
        // The mandate is the starting point for this search only; it is never edited.
        if (!mandate) return { tool: "search", ...apply(base), analysis };
        // Unless the open search already carries it and the message only changes something ("... but not in Europe").
        const m = mandateFilters(mandate, d);
        const carried = m.assets.every((a) => ctx.prev.assets.includes(a)) && (["minPrice", "maxPrice", "minYield", "tenure"] as const).every((k) => m[k] === ctx.prev[k]);
        return { tool: "search", ...apply(ops.mode === "new" || !carried || !changes ? m : base), byMandate: true, analysis };
      }
      case "clarify": {
        const options = (Array.isArray(raw.options) ? raw.options : []).map(cleanOption).filter((o): o is string => !!o).slice(0, 3);
        return options.length >= 2 ? { tool: "clarify", options } : { tool: "search", ...apply(base) };
      }
      case "contact": {
        const deal = targets.length === 1 ? targets[0] : contactDeal(null, state, req, ctx.listings, req.message);
        const question = raw.question === "status" || raw.question === "who" || raw.question === "cancel" ? raw.question : undefined;
        const details = readDetails(req.message);
        return { tool: "contact", details: { ...details, topic: raw.topic === "viewing" && deal ? "viewing" : "call", propertyId: deal }, question, update: !question && !!state.pending && hasDetails(details) && !targets.length };
      }
      case "save":
      case "unsave": {
        const ids = targets.length ? targets : pointedAt(null, ctx);
        return ids.length ? { tool, ids } : (unresolved() ?? { tool: "unresolved", problem: "no-focus", listSize: list.length, asked });
      }
      case "compare":
        if (about === "saved") return { tool: "compare", ids: req.saved ?? [], analysis };
        if (targets.length >= 2) return { tool: "compare", ids: targets, analysis };
        return (!changes && unresolved()) || { tool: "compare", ...apply(base), analysis };
      case "explain": {
        const factsOnly = raw.detail === "facts";
        if (about === "saved") return { tool: "explain", ids: req.saved ?? [], about, factsOnly };
        if (about === "this") return { tool: "explain", ids: [req.viewing!], about, factsOnly };
        if (targets.length) return { tool: "explain", ids: targets, about: "results", factsOnly };
        const bad = unresolved();
        if (bad) return bad;
        // A question with nothing shown yet is answered from a search.
        return list.length ? { tool: "explain", ids: list, about: "results", factsOnly } : { tool: "search", ...apply(base), analysis };
      }
      case "search":
        if (raw.back && !state.searches.length) return { tool: "unresolved", problem: "no-earlier", listSize: 0, asked };
        return { tool: "search", ...apply(base), analysis };
      default:
        // "other", or a tool that doesn't exist.
        return { tool: "other" };
    }
  })();

  // Only a complete search of its own (a place and a type) reads the same in another moment.
  const complete = tool === "search" && raw.mode === "new" && !raw.back && !also.length && !!ops.set.assets && !!(ops.set.regions || ops.set.countries || ops.set.q) && base === ctx.prev;
  if (complete && !known && !state.question && !ctx.answering) readings.set(key, text);
  return { call, also, remember: complete ? text : undefined };
}

/** The request to Claude: fixed instructions (cached), the last few messages, then the state and the message. */
function promptFor(ctx: TurnContext, list: string[], nameOf: (id: string) => string): LlmMessage[] {
  const { req, d, state, user, prev } = ctx;
  const earlier = state.searches.map((s, i) => `${i + 1}. ${JSON.stringify(compactFilters(parseFilters(new URLSearchParams(s), d), d))}`);
  const waiting = [state.pending && `a ${state.pending.details.topic} request`, state.favourites && "a change to the favourites"].filter(Boolean).join(" and ");
  const context = [
    `CURRENT FILTERS: ${JSON.stringify(compactFilters(prev, d))}`,
    earlier.length ? `PREVIOUS SEARCHES:\n${earlier.join("\n")}` : "",
    `SHOWN DEALS (${state.view === "compare" ? "in the compare view" : "in the results"}):\n${list.slice(0, 12).map((id, i) => `${i + 1}. ${nameOf(id)}`).join("\n") || "(none)"}`,
    state.focusId ? `DEAL IN FOCUS ("it"): ${nameOf(state.focusId)}` : "",
    req.viewing ? `OPEN PAGE ("this"): ${nameOf(req.viewing)}` : "",
    `FAVOURITES: ${(req.saved ?? []).length}. MANDATE: ${user.role === "investor" && user.mandate ? "saved" : "none"}. LAST ACTION: ${state.lastAction ?? req.lastAction ?? "none"}.`,
    waiting ? `WAITING FOR A YES: ${waiting}` : "",
    state.question ? `YOU ASKED THEM TO CHOOSE: ${state.question.options.join(" / ")}` : "",
    ctx.answering ? `(They picked this option after asking: ${ctx.answering})` : "",
  ];
  return [
    { role: "system", content: UNDERSTAND, cache: true },
    ...req.history.slice(-4).map((h) => ({ role: h.role, content: h.text.slice(0, h.role === "user" ? 500 : 300) }) as LlmMessage),
    { role: "user", content: `${context.filter(Boolean).join("\n")}\n\nMESSAGE: ${req.message}` },
  ];
}

/** One of the AI's options, reduced to plain short text. */
function cleanOption(o: unknown): string | null {
  if (typeof o !== "string") return null;
  const t = o.replace(/[^\p{L}\p{N}\s€£$%.,'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return t.length >= 3 ? t : null;
}

/** The current filters as short JSON for the prompt (defaults left out). */
function compactFilters(f: Filters, d: FilterDefaults) {
  const out: Record<string, unknown> = {};
  if (f.regions.length) out.regions = f.regions;
  if (f.assets.length) out.assets = f.assets;
  if (f.countries.length) out.countries = f.countries;
  if (f.q) out.q = f.q;
  if (f.minPrice != null || f.maxPrice != null || f.minIncome != null) out.currency = f.ccy;
  for (const k of ["minPrice", "maxPrice", "minYield", "maxYield", "tenure", "access", "minIncome", "minSize", "limit"] as const) {
    if (f[k] != null) out[k] = f[k];
  }
  if (f.sort !== d.sort) out.sort = f.sort;
  return out;
}

type RawOps = { mode?: unknown; set?: AiFilters; remove?: unknown; excludeRegions?: unknown; excludeCountries?: unknown; anywhere?: unknown; back?: unknown };

const BOUNDS = ["minPrice", "maxPrice", "minYield", "maxYield", "minIncome", "minSize", "limit"] as const;
const BOUND_LABEL = { minPrice: "minimum price", maxPrice: "maximum price", minYield: "minimum yield", maxYield: "maximum yield", minIncome: "minimum income", minSize: "minimum size", limit: "number of deals" };

/**
 * The AI's operations, checked: unknown keys and regions are dropped, and every
 * number must come from the investor: said in the message (in digits or words),
 * worked out by the app ("raise my budget by 20%"), or part of an earlier search.
 * `notes` says what was left out; `base` is the search the operations apply to.
 */
function readOps(input: RawOps, ctx: TurnContext): { ops: FilterOps; notes: string[]; base: Filters } {
  const { d, places, prev, state } = ctx;
  const message = ctx.req.message;
  // The model sometimes nests the operations inside "set": lift them out.
  const nested = (input.set && typeof input.set === "object" ? input.set : {}) as RawOps & AiFilters;
  const given = nested as Record<string, unknown>;
  const all = toFilters(nested, d);
  const has = (k: keyof AiFilters) => given[k] != null && given[k] !== "";
  const words = normalise(message);
  const geo = geography(words);
  const notes: string[] = [];
  const set: Partial<Filters> = {};
  let mode: FilterOps["mode"] = (input.mode ?? nested.mode) === "new" ? "new" : "refine";
  let base = prev;

  if (has("regions") && all.regions.length) set.regions = all.regions;
  if (has("assets") && all.assets.length) set.assets = all.assets;
  if (has("countries") && all.countries.length) set.countries = all.countries;
  if (has("q") && all.q) set.q = all.q;
  if (has("sort") && all.sort) set.sort = all.sort;
  if (has("tenure") && all.tenure) set.tenure = all.tenure;
  if (has("access") && all.access) set.access = all.access;

  // Numbers
  const own = parseMessage(message, parseFilters(new URLSearchParams(""), d), d, places).filters;
  const digits = new Set((words.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  const numbers = BOUNDS.filter((k) => has(k) && all[k] != null).map((k) => [k, all[k] as number] as const);
  const said = (k: (typeof BOUNDS)[number], v: number) => own[k] === v || digits.has(v) || ((k.endsWith("Price") || k === "minIncome") && digits.has(v / 1000));
  const back = Number(input.back ?? 0);
  // "Go back to the European ones": by number, or recognised by its figures.
  const earlier = state.searches.map((s) => parseFilters(new URLSearchParams(s), d));
  const restored = earlier[back - 1] ?? (mode === "new" && !digits.size && numbers.length ? earlier.find((f) => numbers.every(([k, v]) => f[k] === v)) : undefined);
  if (restored) {
    base = restored;
    mode = "refine";
  }
  const relative = relativeChange(words, base);
  if (relative) {
    mode = "refine";
    if (relative.value != null) set[relative.key] = relative.value;
    else notes.push(NO_BOUND[relative.key]);
  } else {
    for (const [k, v] of numbers) {
      if (said(k, v) || base[k] === v) set[k] = v;
      // A figure the message doesn't contain is ignored; said aloud if the message did have figures.
      else if (digits.size) notes.push(`left out a ${BOUND_LABEL[k]} of ${v}, because I couldn't match it to a figure in your message`);
    }
  }

  // Currency: only one the message names, or a misspelt one next to an amount.
  const named = currenciesIn(message);
  const ccy = has("currency") && String(given.currency).toUpperCase() === all.ccy ? all.ccy : undefined;
  if (ccy && (named.includes(ccy) || (!named.length && digits.size > 0))) set.ccy = ccy;
  else if (named.length && numbers.length) set.ccy = named[0];

  const regionIds = REGIONS.map((r) => r.id) as string[];
  const rawExcluded = Array.isArray(input.excludeRegions) && input.excludeRegions.length ? input.excludeRegions : nested.excludeRegions;
  let excludeRegions = Array.isArray(rawExcluded) ? (rawExcluded.filter((r) => regionIds.includes(r as string)) as RegionId[]) : [];
  // "Not in Europe" read as "Rest of the World", or as Europe itself: the investor's words win.
  if (geo.excluded.length && !excludeRegions.length && !geo.named.includes("rest-of-world") && set.regions?.every((r) => r === "rest-of-world" || geo.excluded.includes(r))) {
    excludeRegions = geo.excluded;
    delete set.regions;
  }
  const remove = input.remove ?? nested.remove;
  return {
    base,
    notes,
    ops: {
      mode,
      set,
      remove: Array.isArray(remove) ? remove.filter((k): k is FilterKey => FILTER_KEYS.includes(k as FilterKey)) : [],
      excludeRegions,
      excludeCountries: toCountries(input.excludeCountries ?? nested.excludeCountries),
      anywhere: input.anywhere === true || nested.anywhere === true,
    },
  };
}
