import "server-only";
import { parseFilters, SORTS, type FilterDefaults, type Filters, type Listing } from "@/lib/filters";
import { mandateQuery } from "@/lib/recommend";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";
import type { Mandate, User } from "@/lib/types";
import { isCountCorrection, parseMessage, regionsIn, requestedCount } from "./fallback";
import { toFilters } from "./intent";
import { aiConfigured, chat, type LlmMessage } from "./llm";
import { findReference, resolveReference, type Reference } from "./references";
import { hasDetails, isNo, isYes, readDetails } from "./slots";
import { activeList, type ConversationState } from "./state";
import type { ToolCall } from "./tools";
import type { AssistantRequest, AssistantResponse } from "./types";

// Step 1 of a turn: what does the message ask for? The answer is one typed
// tool call (tools.ts). Order matters and is fixed:
//   1. replies to something pending ("yes", "no", "at 3 PM Dubai time")
//   2. greetings and thanks
//   3. calls and meetings, the investor's favourites, the open property page
//   4. references to deals already in play ("the first two", "it", "those")
//   5. a fresh search on the mandate, or a corrected number ("I said 2")
//   6. the built-in reader
// When the AI is available (P2) it picks the tool for everything after step 2,
// given the conversation state; steps 3–6 are the fallback during an outage.

export type TurnContext = {
  req: AssistantRequest;
  user: User;
  listings: Listing[];
  d: FilterDefaults;
  state: ConversationState;
  /** The active search as filters. */
  prev: Filters;
  cities: string[];
  countries: string[];
};

export type Interpretation = { call: ToolCall; source: AssistantResponse["source"] };

const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening)|hiya)\b[\s!.,]*$/;
const THANKS = /^(thanks?|thank you|cheers|great|perfect|ok(ay)?|nothing)\b[\w\s!.,]{0,20}$/;
const CONTACT_WORDS =
  /\b(advis[oe]rs?|call me|a call|the call|my call|phone|ring me|meeting|appointment|viewing|visit|schedul\w*|book(ed|ing)? (a|the|my|in)|speak (to|with)|talk (to|with)|get in touch|contact)\b/;
const SAVED_WORDS = /\b(favou?rite[ds]?|favs?|saved|shortlist(ed)?|bookmarked|my (list|picks))\b/;
const THIS_WORDS = /\bthis( one| property| deal| asset| building| opportunity| investment| scheme)?\b/;
const PROFILE_WORDS =
  /\b(my (investment )?(profile|mandate|criteria|preferences|requirements|strategy)|based on (me|my)|for me|suits? me|suitable for me|(would|do|can|could) you (suggest|recommend)|recommend(ation)?s?|what should i (buy|invest in|look at))\b/;
/** The verbs that pick a tool for deals already pointed at. */
const COMPARE_VERB = /\bcompare\b/;
const SAVE_VERB = /\b(save|add (it|them|this|that|these|those)? ?to (my )?(favou?rites|shortlist)|favou?rite (it|this|that)|bookmark)\b/;

export async function interpret(ctx: TurnContext): Promise<Interpretation> {
  const { req, state, d, user } = ctx;
  const msg = req.message;
  const t = msg.toLowerCase().trim();
  const app = (call: ToolCall): Interpretation => ({ call, source: "app" });
  const blank = parseFilters(new URLSearchParams(""), d);
  // What the message says on its own, without the conversation.
  const parsedOwn = parseMessage(msg, blank, d, ctx.cities);
  const own = parsedOwn.filters;
  // A recognised place or deal type (not the whole sentence kept as search words).
  const namesScope = own.regions.length > 0 || own.assets.length > 0 || own.countries.length > 0 || (!!own.q && !parsedOwn.keywordOnly);

  // 1. Replies to something pending
  if (isYes(msg)) return app({ tool: "confirm" });
  if (isNo(msg)) return app({ tool: "cancel" });
  if (state.pending?.kind === "contact" && own.assets.length === 0) {
    const details = readDetails(msg);
    if (hasDetails(details)) return app({ tool: "contact", details, update: true });
  }

  // 2. Small talk
  if (GREETING.test(t)) return app({ tool: "greet" });
  // A longer "thanks, now show hotels" goes to the AI when it is available.
  if (THANKS.test(t) && (!aiConfigured() || t.split(/\s+/).length <= 3)) return app({ tool: "thanks" });

  // The deals the message could point at by name: those in play, then the open page.
  const inPlay = new Set([...state.shownIds, ...state.comparedIds, ...(state.focusId ? [state.focusId] : []), ...(req.saved ?? []), ...(req.viewing ? [req.viewing] : [])]);
  const candidates = ctx.listings.filter((l) => inPlay.has(l.locked ? l.teaser.id : l.property.id));
  const ref = findReference(msg, candidates);

  // P2: the AI picks the tool. The rules below only run if it is unavailable.
  const asked = requestedCount(msg);
  if (aiConfigured()) {
    const call = await understand(ctx, ref);
    if (call) return { call: withOwnWords(call, msg, asked, "ai"), source: "ai" };
    console.warn("assistant: AI unavailable, answered by the built-in rules");
  }

  // 3. Calls and meetings
  if (CONTACT_WORDS.test(t)) {
    const about = contactDeal(ref, state, req, ctx.listings, msg);
    const question = /\b(scheduled|booked|confirmed|arranged|sent)\b/.test(t) && /\?|\b(is|has|have|did|was)\b/.test(t) ? "status" : /\bwho\b/.test(t) && /\badvis[oe]r\b/.test(t) ? "who" : undefined;
    const topic = /\b(viewing|visit|tour)\b/.test(t) && about ? "viewing" : "call";
    return app({ tool: "contact", details: { ...readDetails(msg), topic, propertyId: about }, question });
  }
  // The investor's favourites, and the property page they have open
  if (SAVED_WORDS.test(t)) {
    if (COMPARE_VERB.test(t)) return app({ tool: "compare", ids: req.saved ?? [] });
    return app({ tool: "explain", ids: req.saved ?? [], about: "saved" });
  }
  if (req.viewing && THIS_WORDS.test(t) && !namesScope) return app({ tool: "explain", ids: [req.viewing], about: "this" });

  // 4. Deals already in play. A message that names a new region, asset class,
  // country or place is a search instead ("is it possible to see hotels in Dubai?").
  if (ref && !(namesScope && ref.kind !== "named")) {
    const r = resolveReference(ref, state);
    const asked = msg.trim().slice(0, 60);
    const wantsCompare = COMPARE_VERB.test(t);
    if (r.problem && !(wantsCompare && r.ids.length >= 2)) {
      return app({ tool: "unresolved", problem: r.problem, listSize: r.listSize, asked });
    }
    if (wantsCompare) return app({ tool: "compare", ids: r.ids });
    if (SAVE_VERB.test(t)) return app({ tool: "save", ids: r.ids });
    return app({ tool: "explain", ids: r.ids, about: "results" });
  }

  // 5. Suggestions from the mandate; a corrected number
  const mandate = user.role === "investor" ? user.mandate : undefined;
  if (mandate && PROFILE_WORDS.test(t) && !(namesScope || own.minYield != null || own.minPrice != null || own.maxPrice != null || own.tenure)) {
    return { call: { tool: "search", filters: mandateFilters(mandate, d), byMandate: true }, source: "fallback" };
  }
  const lastAction = state.lastAction ?? req.lastAction;
  if (asked && req.history.length && isCountCorrection(msg)) {
    const filters = { ...ctx.prev, limit: asked };
    return app(lastAction === "compare" ? { tool: "compare", filters } : { tool: "search", filters });
  }

  // 6. The built-in reader
  const parsed = parseMessage(msg, ctx.prev, d, ctx.cities);
  const list = activeList(state);
  const call: ToolCall =
    parsed.action === "compare"
      ? { tool: "compare", filters: parsed.filters }
      : parsed.action === "answer" && list.length
        ? { tool: "explain", ids: list, about: "results" }
        : { tool: "search", filters: parsed.filters, keywordOnly: parsed.keywordOnly };
  return { call: withOwnWords(call, msg, asked, "fallback"), source: "fallback" };
}

/** The person's own words win on two things the AI has got wrong: how many
 * deals ("compare 2") and a loosely typed region ("middleeast"). */
function withOwnWords(call: ToolCall, msg: string, asked: number | null | undefined, source: "ai" | "fallback"): ToolCall {
  if ((call.tool === "search" && !call.byMandate) || (call.tool === "compare" && call.filters)) {
    const f = call.filters!;
    if (asked) f.limit = asked;
    const named = regionsIn(msg);
    if (source === "ai" && named.length && !f.regions.length) f.regions = named;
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
  if (req.viewing && listings.some((l) => (l.locked ? l.teaser.id : l.property.id) === req.viewing)) return req.viewing;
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

async function understand(ctx: TurnContext, ref: Reference | null): Promise<ToolCall | null> {
  const { req, d, state, user } = ctx;
  const list = activeList(state);
  const byId = new Map(ctx.listings.map((l) => [l.locked ? l.teaser.id : l.property.id, l]));
  const nameOf = (id: string) => {
    const l = byId.get(id);
    return !l ? "?" : l.locked ? "Off-market deal (details need an NDA)" : l.property.name;
  };
  const listText = list
    .slice(0, 12)
    .map((id, i) => `${i + 1}. ${nameOf(id)}`)
    .join("\n");
  const mandate = user.role === "investor" ? user.mandate : undefined;
  const pending = state.pending?.details;

  const system = `You decide what an investor's message asks Knight Frank's commercial property portal to do.
Reply with ONE JSON object and nothing else:
{"tool": "...", "targets": [ ... ], "about": "...", "filters": { ... }, "topic": "...", "question": "...", "options": [ ... ]}

tool (pick exactly one):
- "search": find or refine listings (the default for anything about deals that isn't one of the others).
- "compare": compare deals ("compare them", "compare the top 3 ...", "compare my favourites").
- "explain": a question about deals already in play ("why is this yield higher?", "which is cheapest?", "are any of these worth a visit?", "what does my advisor think of these yields?").
- "mandate": suggestions from the investor's saved mandate ("what would you recommend for me?"), with no new criteria of their own.
- "contact": the investor asks to speak to someone, arrange a call, meeting or viewing, gives a time for one, or asks whether one is booked. Mentioning an advisor or a visit is NOT a contact request by itself.
- "save": add deals to favourites.
- "clarify": the message asks for two or more different searches at once ("hotels in Dubai and offices in London"). Put each request, in a few words, in "options".
- "other": not about the listings (small talk, general knowledge, account questions).

targets: when the message points at deals in SHOWN DEALS ("the second one", "the first two", "those", a name), their 1-based positions in that list. Omit otherwise.
about (explain/compare only): "saved" for the investor's favourites, "this" for the OPEN PAGE, otherwise "results".
topic (contact only): "viewing" for a site visit or tour, otherwise "call". question (contact only): "status" if they ask whether a call is booked, "who" if they ask who their advisor is.

filters (search and compare only; omit a key to leave it unset). Return the COMPLETE filter set after this message: start from CURRENT FILTERS, change only what the user asks, and drop filters only when the user widens or starts a new search. A new region together with a new asset class is a new search: reset the others. A new asset class alone ("hotels instead") keeps the region. "Back to the earlier ones" restores the filters of that earlier search from the conversation. "Cheaper" means sort "price-asc"; "the good ones" or "the best" means sort "match" when there is a mandate, else "yield-desc".
- regions: array of ${REGIONS.map((r) => `"${r.id}"`).join(", ")}. UK is separate from Europe.
- assets: array of ${ASSET_CLASSES.map((a) => `"${a.id}" (${a.label})`).join(", ")}. Logistics, warehouses and data centres are "industrial".
- countries: array, only from: ${ctx.countries.join(", ")}.
- q: free-text keywords ONLY for a property name, city, street, tenant, or a type narrower than its asset class (e.g. "Manchester", "data centre", "cold storage", "care home", "student housing"). Never put asset-class words (logistics, warehouse, industrial, office, retail, hotel, mixed use), regions, countries or numbers here. For a narrower type, also set its asset class ("data centres" → assets ["industrial"], q "data centre").
- currency: one of ${["EUR", "GBP", "USD", "AED", "SAR", "SGD", "HKD", "JPY", "AUD"].join(", ")}. The currency the user's prices are in (€ → EUR, £ → GBP, $ → USD). Default ${d.ccy}.
- minPrice, maxPrice: numbers in MILLIONS of that currency ("€150m" → 150, "AED 1.2bn" → 1200).
- minYield, maxYield: percentages ("above 6.5%" → minYield 6.5).
- tenure: "freehold" or "leasehold" ("excluding leasehold" → "freehold").
- minIncome: millions per year. minSize: square metres.
- sort: one of ${SORTS.map((s) => `"${s.id}"`).join(", ")} ("highest-yielding" → "yield-desc").
- limit: a number when the user asks for "the top N" / "the three ...".
"Income-producing" needs no filter. Do not invent filters the user did not ask for.`;

  const context = [
    `CURRENT FILTERS: ${JSON.stringify(compactFilters(ctx.prev, d))}`,
    `SHOWN DEALS (${state.view === "compare" ? "in the compare view" : "in the results"}):\n${listText || "(none)"}`,
    state.focusId ? `DEAL IN FOCUS ("it"): ${nameOf(state.focusId)}` : "",
    req.viewing ? `OPEN PAGE ("this"): ${nameOf(req.viewing)}` : "",
    `FAVOURITES: ${(req.saved ?? []).length}`,
    `MANDATE: ${mandate ? "saved" : "none"}`,
    `LAST ACTION: ${state.lastAction ?? req.lastAction ?? "none"}`,
    pending ? `WAITING FOR CONFIRMATION: a ${pending.topic ?? "call"} request` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const messages: LlmMessage[] = [
    { role: "system", content: system },
    ...req.history.slice(-6).map((h) => ({ role: h.role, content: h.text }) as LlmMessage),
    { role: "user", content: `${context}\n\nMESSAGE: ${req.message}` },
  ];
  const text = await chat(messages, { job: "fast", json: true, maxTokens: 1500, effort: "medium" });
  if (!text) return null;
  let raw: { tool?: unknown; action?: unknown; filters?: Record<string, unknown>; targets?: unknown; about?: unknown; topic?: unknown; question?: unknown; options?: unknown };
  try {
    raw = JSON.parse(text);
  } catch {
    console.error("[assistant] could not read the AI's JSON:", text.slice(0, 200));
    return null;
  }
  // "action" is the older name of the same field; "answer" the older name of "explain".
  const name = String(raw.tool ?? raw.action ?? "search");
  const tool = name === "answer" ? "explain" : name;
  const filters = toFilters(raw.filters ?? {}, d, ctx.countries);
  // Positions are checked against the list the investor sees; anything else is ignored.
  let targets = Array.isArray(raw.targets)
    ? [...new Set(raw.targets.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= list.length).map((n) => list[n - 1]))]
    : [];
  // The app's own reading of "the first two" / "it" backs up missing targets.
  const resolved = ref ? resolveReference(ref, state) : null;
  if (!targets.length && resolved && !resolved.problem) targets = resolved.ids;
  const asked = req.message.trim().slice(0, 60);
  const unresolved = (): ToolCall | null =>
    resolved?.problem ? { tool: "unresolved", problem: resolved.problem, listSize: resolved.listSize, asked } : null;
  const about = raw.about === "saved" ? "saved" : raw.about === "this" && req.viewing ? "this" : "results";

  switch (tool) {
    case "other":
      return { tool: "other" };
    case "greet":
      return { tool: "greet" };
    case "thanks":
      return { tool: "thanks" };
    case "mandate":
      return mandate ? { tool: "search", filters: mandateFilters(mandate, d), byMandate: true } : { tool: "search", filters };
    case "clarify": {
      const options = Array.isArray(raw.options) ? raw.options.map(cleanOption).filter((o): o is string => !!o).slice(0, 3) : [];
      return options.length >= 2 ? { tool: "clarify", options } : { tool: "search", filters };
    }
    case "contact": {
      const deal = targets.length === 1 ? targets[0] : contactDeal(null, state, req, ctx.listings, req.message);
      const question = raw.question === "status" || raw.question === "who" ? raw.question : undefined;
      return { tool: "contact", details: { ...readDetails(req.message), topic: raw.topic === "viewing" && deal ? "viewing" : "call", propertyId: deal }, question };
    }
    case "save": {
      const ids = targets.length ? targets : state.focusId ? [state.focusId] : req.viewing ? [req.viewing] : [];
      return ids.length ? { tool: "save", ids } : (unresolved() ?? { tool: "unresolved", problem: "no-focus", listSize: list.length, asked });
    }
    case "compare":
      if (about === "saved") return { tool: "compare", ids: req.saved ?? [] };
      if (targets.length >= 2) return { tool: "compare", ids: targets };
      return { tool: "compare", filters };
    case "explain": {
      if (about === "saved") return { tool: "explain", ids: req.saved ?? [], about: "saved" };
      if (about === "this") return { tool: "explain", ids: [req.viewing!], about: "this" };
      if (targets.length) return { tool: "explain", ids: targets, about: "results" };
      const bad = unresolved();
      if (bad) return bad;
      // A question with nothing shown yet is answered from a search.
      if (list.length) return { tool: "explain", ids: list, about: "results" };
      return { tool: "search", filters };
    }
    default:
      return { tool: "search", filters };
  }
}

/** One of the AI's "which first?" options, reduced to plain short text. */
function cleanOption(o: unknown): string | null {
  if (typeof o !== "string") return null;
  const t = o.replace(/[^\p{L}\p{N}\s€£$%.,'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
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
  for (const k of ["minPrice", "maxPrice", "minYield", "maxYield", "tenure", "minIncome", "minSize", "limit"] as const) {
    if (f[k] != null) out[k] = f[k];
  }
  if (f.sort !== d.sort) out.sort = f.sort;
  return out;
}
