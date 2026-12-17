import "server-only";
import { placeName } from "@/components/property-card";
import {
  applyFilters,
  hiddenLockedCount,
  listingId,
  parseFilters,
  SORTS,
  toQuery,
  type FilterDefaults,
  type Filters,
  type Listing,
} from "@/lib/filters";
import { formatIncome, formatMoney, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { ASSET_CLASSES, REGIONS, assetClassLabel, regionLabel } from "@/lib/taxonomy";
import { mandateFit, mandateQuery } from "@/lib/recommend";
import type { Mandate, Property, User } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { getEnquiries } from "@/lib/activity";
import { getStaffReview } from "@/lib/staff-review";
import { timeAgo } from "@/lib/format";
import { isCountCorrection, parseMessage, regionsIn, requestedCount } from "./fallback";
import { toAction, toFilters, type Intent } from "./intent";
import { aiConfigured, chat, type LlmMessage } from "./llm";
import type { AssistantRequest, AssistantResponse, RequestProposal } from "./types";

// How a question is answered:
//  1. Understand it: the AI (or the built-in parser) turns the message into filters.
//  2. Search: our own filter code runs over the listings this user may see,
//     exactly as the portal does. Confidential deals are already reduced to
//     teasers for investors without an NDA, so the AI never sees their details.
//  3. Reply: the AI writes a short answer from the returned rows only.
// The page then opens the portal with the same filters, so the grid, chips and
// counts match what the assistant said.

const MAX_COMPARE = 4;

// Recent answers, so repeating a question (as in a demo) costs no AI quota.
// Keyed by user, what they can see, the question and the current view.
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: AssistantResponse }>();

export async function runAssistant(
  req: AssistantRequest,
  user: User,
  listings: Listing[],
  d: FilterDefaults,
): Promise<AssistantResponse> {
  const visible = listings.filter((l) => !l.locked).length;
  const cacheKey = JSON.stringify([
    user.id,
    visible,
    user.mandate,
    req.message.toLowerCase(),
    req.current,
    req.saved,
    req.viewing,
    req.lastAction,
  ]);
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await answer(req, user, listings, d);
  if (value.source === "ai") {
    cache.set(cacheKey, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return value;
}

async function answer(
  req: AssistantRequest,
  user: User,
  listings: Listing[],
  d: FilterDefaults,
): Promise<AssistantResponse> {
  // "Why should I choose my saved deal?", "Is this one freehold?": about the
  // investor's own deals, not a new search.
  const quick = smallTalk(req, user);
  if (quick) return quick;
  if (wantsContact(req)) return contactReply(req, user, listings);
  const scope = personalScope(req);
  if (scope) return answerAbout(scope, req, user, listings);

  const prev = parseFilters(new URLSearchParams(req.current), d);
  const countries = [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.country])))].sort();

  // 1. Understand. "What would you suggest for my profile?" is a fresh search on
  // the investor's saved mandate (earlier filters don't carry over).
  const mandate = user.role === "investor" ? user.mandate : undefined;
  const byMandate = mandate ? mandateSearch(req, mandate, d) : null;
  let source: AssistantResponse["source"] = "fallback";
  let intent: Intent | null = byMandate ? { action: "search", filters: byMandate } : null;
  // "I said 2", "no, just two": repeat the last answer (a search or a compare)
  // on the same filters with the new number. No AI needed, so it can't drift.
  const asked = requestedCount(req.message);
  if (!byMandate && asked && req.history.length && isCountCorrection(req.message)) {
    intent = { action: req.lastAction ?? "search", filters: { ...prev, limit: asked } };
    source = "app";
  } else if (byMandate) {
    if (aiConfigured()) source = "ai";
  } else if (aiConfigured()) {
    intent = await understand(req, prev, d, countries);
    if (intent) source = "ai";
    else console.warn("assistant: AI unavailable, answered by the built-in search");
  }
  const cities = [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.city])))];
  intent ??= parseMessage(req.message, prev, d, cities);
  if (intent.action === "contact") return contactReply(req, user, listings);
  if (intent.action === "other") return outOfScope(user, source);
  // The person's own words win over the AI on two things it has got wrong:
  // how many deals ("compare 2") and a region typed loosely ("middleeast").
  if (asked && (intent.action === "search" || intent.action === "compare")) intent.filters.limit = asked;
  const named = regionsIn(req.message);
  if (source === "ai" && named.length && !intent.filters.regions.length) intent.filters.regions = named;

  // 2. Search (same code as the portal)
  const f = intent.filters;
  const results = applyFilters(listings, f);
  const open = results.filter((l): l is Extract<Listing, { locked: false }> => !l.locked);
  // For a name or keyword search, don't mention hidden off-market deals: "3
  // off-market deals need an NDA" after searching a name could hint it exists.
  const lockedHidden = f.q ? 0 : hiddenLockedCount(listings, f);
  const lockedInResults = f.q ? 0 : results.length - open.length;
  const portalHref = `/portal${toQuery(f, d) ? `?${toQuery(f, d)}` : ""}`;

  // The built-in reader understood nothing, and searching the words as typed
  // found nothing: say so honestly rather than show an empty portal.
  if (intent.keywordOnly && results.length === 0) {
    return {
      source,
      stay: true,
      reply:
        "Sorry, I couldn't work out what you're looking for. Try naming a region, asset class, yield or price, " +
        'for example "logistics in Europe above 6%", "hotels in the Middle East under AED 500m" or "compare the top 2 offices in the UK".',
    };
  }

  let href = portalHref;
  let note = "";
  let compared = 0;
  if (intent.action === "compare") {
    const ids = open.slice(0, Math.min(f.limit ?? MAX_COMPARE, MAX_COMPARE)).map((l) => l.property.id);
    if (user.role !== "investor") note = "Side-by-side comparison is part of the investor view, so the results are shown in the portal instead.";
    else if (f.limit === 1) note = "Comparing needs at least two deals, so the top one is shown in the portal instead.";
    else if (ids.length < 2) note = "There are fewer than two open deals to compare, so the results are shown in the portal instead.";
    else {
      href = `/compare?ids=${ids.join(",")}`;
      compared = ids.length;
      if (f.limit && f.limit > MAX_COMPARE) note = `The compare view shows up to ${MAX_COMPARE} deals at once, so these are the first ${MAX_COMPARE}.`;
    }
  }

  const facts = {
    basis: byMandate && mandate ? describeMandate(mandate) : null,
    filters: describeFilters(f),
    total: results.length,
    lockedInResults,
    lockedHiddenByDetailFilters: lockedHidden,
    // Only mentioned when some results fit (a "0 fit" note on every answer is noise).
    mandateFits: user.role === "investor" && user.mandate ? open.filter((l) => l.fits).length || null : null,
    opening: href.startsWith("/compare") ? "compare view" : "portal results",
    note,
    // When comparing, only the deals actually compared, so the summary can't mention a third.
    rows: open
      .slice(0, compared || (intent.action === "answer" ? 10 : 6))
      .map((l) => row(l.property, l.fits, intent.action === "answer")),
  };

  // 3. Reply
  let reply: string | null = null;
  if (source === "ai") {
    // Off-market deals are described by the app, not the AI: it could guess a
    // detail (a country, a yield) that is confidential.
    reply = await respond(req, intent.action, { ...facts, note: "", lockedInResults: 0, lockedHiddenByDetailFilters: 0 });
    const offMarket = offMarketLine(facts.lockedInResults + facts.lockedHiddenByDetailFilters, f);
    // Notices the user must see are added by the app, not left to the AI's wording.
    if (reply) reply = [reply, offMarket, note].filter(Boolean).join("\n\n");
  }
  reply ??= templateReply(intent.action, facts, source === "fallback" && aiConfigured());

  return { reply, href, count: results.length, source, query: toQuery(f, d), action: compared ? "compare" : "search" };
}

// ─── Calls, meetings and anything outside the listings ──────────────────────
// The assistant can't book calls or see diaries, so these get a fixed, honest
// reply instead of an AI answer that might promise something.

const CONTACT_WORDS =
  /\b(advis[oe]rs?|call me|a call|the call|my call|phone|ring me|meeting|appointment|viewing|visit|schedul\w*|book(ed|ing)? (a|the|my|in)|speak (to|with)|talk (to|with)|get in touch|contact)\b/;
const TIME_WORDS =
  /\b(today|tomorrow|tonight|this (morning|afternoon|evening)|next week|monday|tuesday|wednesday|thursday|friday|\d{1,2}([:.]\d{2}| \d{2})\s*(am|pm)?|\d{1,2}\s*(am|pm))\b/;
const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening)|hiya)\b[\s!.,]*$/;
const THANKS = /^(thanks?|thank you|cheers|great|perfect|ok(ay)?|nothing)\b[\w\s!.,]{0,20}$/;
const HOW_TO = '"Speak to Knight Frank"';
const PROPOSE = "check the details below and press Send";

function wantsContact(req: AssistantRequest) {
  const t = req.message.toLowerCase();
  if (CONTACT_WORDS.test(t)) return true;
  // "Today at 14:50 works for me" right after a reply about calls.
  const last = [...req.history].reverse().find((h) => h.role === "assistant");
  return !!last && (last.text.includes(PROPOSE) || last.text.includes(HOW_TO)) && TIME_WORDS.test(t);
}

function advisorOf(user: User) {
  const a = user.role === "investor" && user.advisorId ? findUserById(user.advisorId) : null;
  return a ? { name: a.name, first: a.name.split(" ")[0], text: `${a.name}, ${a.title}${a.phone ? ` (${a.phone})` : ""}` } : null;
}

/** "today at 14 50" → "today at 14:50"; "tomorrow 3pm" → "tomorrow at 3pm". "" if no time is given. */
export function extractWhen(message: string) {
  const t = message.toLowerCase();
  const day = t.match(/\b(today|tomorrow|tonight|this (?:morning|afternoon|evening)|next week|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/)?.[1];
  const m = t.match(/\b(\d{1,2})(?:[:.\s](\d{2}))?\s*(am|pm)\b|\b(\d{1,2})[:.\s](\d{2})\b/);
  let time = "";
  if (m) time = m[3] ? `${m[1]}${m[2] ? `:${m[2]}` : ""}${m[3]}` : `${m[4].padStart(2, "0")}:${m[5]}`;
  if (time && Number(time.split(":")[0]) > 23) time = "";
  return [day, time && `at ${time}`].filter(Boolean).join(" ");
}

/** The deal a request is about: the open property page, or a listing named in the message. */
function dealFor(req: AssistantRequest, listings: Listing[]) {
  if (req.viewing) {
    const l = listings.find((x) => listingId(x) === req.viewing);
    if (l) return { id: req.viewing, name: l.locked ? "Off-market opportunity" : l.property.name };
  }
  const t = req.message.toLowerCase();
  for (const l of listings) {
    if (l.locked) continue; // never match a confidential name
    const name = l.property.name.toLowerCase();
    const short = name.split(" ").slice(0, 2).join(" ");
    if (t.includes(name) || (short.length > 6 && t.includes(short))) return { id: l.property.id, name: l.property.name };
  }
  return null;
}

async function contactReply(req: AssistantRequest, user: User, listings: Listing[]): Promise<AssistantResponse> {
  const a = advisorOf(user);
  const base = { source: "app" as const, stay: true };
  if (!a) return { ...base, reply: "I can't book calls or meetings. Client contact details and enquiries are in the staff area." };

  const t = req.message.toLowerCase();
  const deal = dealFor(req, listings);
  const topic: RequestProposal["topic"] = /\b(viewing|visit|tour)\b/.test(t) && deal ? "viewing" : "call";
  const proposal: RequestProposal = {
    topic,
    when: extractWhen(req.message),
    propertyId: deal?.id,
    propertyName: deal?.name,
    advisorName: a.name,
  };
  const what = topic === "viewing" ? `a viewing of ${deal!.name}` : `a call${deal ? ` about ${deal.name}` : ""}`;

  // "Is my call scheduled?": say what has really been sent, and whether the advisor has picked it up.
  if (/\b(scheduled|booked|confirmed|arranged|sent)\b/.test(t) && /\?|\b(is|has|have|did|was)\b/.test(t)) {
    const review = await getStaffReview();
    const sent = (await getEnquiries(user.id)).find((e) => !e.sample && e.via === "assistant");
    if (sent) {
      const status = review.handled[sent.ref]
        ? `${a.first} has picked it up and will confirm the time with you directly.`
        : `${a.first} hasn't picked it up yet and will confirm the time with you directly.`;
      return {
        ...base,
        reply: `Your request${sent.when ? ` for ${sent.when}` : ""} (ref ${sent.ref}) reached ${a.first} ${timeAgo(sent.at)}. ${status} Nothing is booked until ${a.first} confirms.`,
      };
    }
    return { ...base, reply: `No, nothing has been booked or requested yet. I can send ${a.first} a request for you: ${PROPOSE}.`, proposal };
  }
  // Just a time, in reply to the offer: confirm it briefly.
  if (proposal.when && !CONTACT_WORDS.test(t)) {
    return {
      ...base,
      reply: `Got it: ${proposal.when}. Please ${PROPOSE}; ${a.first} gets the request straight away and will confirm the time with you.`,
      proposal,
    };
  }
  if (/\bwho\b/.test(t) && /\badvis[oe]r\b/.test(t)) {
    return { ...base, reply: `Your advisor is ${a.text}. If you'd like a call, I can send ${a.first} a request: ${PROPOSE}.`, proposal };
  }
  return {
    ...base,
    reply: `I can send ${a.text} a request for ${what}. I can't book it myself; ${a.first} confirms the time with you. Please ${PROPOSE}.`,
    proposal,
  };
}

/** Greetings, thanks, and anything that isn't about the listings. */
function smallTalk(req: AssistantRequest, user: User): AssistantResponse | null {
  const t = req.message.toLowerCase().trim();
  const first = user.name.split(" ")[0];
  if (GREETING.test(t)) {
    return { source: "app", reply: `Hello ${first}. I can find, compare and explain Knight Frank's listings. Try "logistics in Europe above 6%" or "compare my saved deals".`, stay: true };
  }
  if (THANKS.test(t)) return { reply: "You're welcome. Ask me anything else about the listings.", source: "app", stay: true };
  return null;
}

function outOfScope(user: User, source: AssistantResponse["source"]): AssistantResponse {
  const a = advisorOf(user);
  return {
    reply: `I can only help with Knight Frank's listings: finding deals, comparing them and answering questions about them.${a ? ` For anything else, ${a.text} is happy to help.` : ""}`,
    source,
    stay: true,
  };
}

// ─── Questions about the shortlist or the open property ─────────────────────

type Scope = { kind: "saved" | "this"; ids: string[] };

const SAVED_WORDS = /\b(favou?rite[ds]?|favs?|saved|shortlist(ed)?|bookmarked|my (list|picks))\b/;
const THIS_WORDS = /\bthis( one| property| deal| asset| building| opportunity| investment| scheme)?\b/;

/** Does the message ask about the investor's saved deals, or the property they are looking at? */
function personalScope(req: AssistantRequest): Scope | null {
  const t = req.message.toLowerCase();
  if (SAVED_WORDS.test(t)) return { kind: "saved", ids: req.saved ?? [] };
  if (req.viewing && THIS_WORDS.test(t)) return { kind: "this", ids: [req.viewing] };
  return null;
}

async function answerAbout(scope: Scope, req: AssistantRequest, user: User, listings: Listing[]): Promise<AssistantResponse> {
  const plain = (reply: string, extra: Partial<AssistantResponse> = {}): AssistantResponse => ({
    reply,
    source: "app",
    stay: true,
    ...extra,
  });
  if (scope.kind === "saved" && user.role !== "investor") {
    return plain("Favourites are part of the investor view. Each client's saved deals are on their client page in the staff area.");
  }

  // Only deals this user can see: unknown ids are dropped, locked ones stay teasers.
  const byId = new Map(listings.map((l) => [listingId(l), l]));
  const picked = scope.ids.flatMap((id) => byId.get(id) ?? []);
  const open = picked.filter((l): l is Extract<Listing, { locked: false }> => !l.locked);
  const locked = picked.length - open.length;

  if (scope.kind === "saved" && picked.length === 0) {
    return plain("You haven't saved any deals yet. Tap the heart on a card or a property page to add it to your favourites, then ask me again.");
  }
  if (open.length === 0) {
    return plain(
      scope.kind === "this"
        ? "This deal is confidential. Sign the NDA on this page to see its details, and I can then answer questions about it."
        : `Your saved ${locked === 1 ? "deal is" : "deals are"} confidential. Sign the NDA to see the details, and I can then compare ${locked === 1 ? "it" : "them"} for you.`,
    );
  }

  const href =
    /\bcompare\b/.test(req.message.toLowerCase()) && open.length >= 2 && user.role === "investor"
      ? `/compare?ids=${open.slice(0, Math.max(2, Math.min(requestedCount(req.message) ?? MAX_COMPARE, MAX_COMPARE))).map((l) => l.property.id).join(",")}`
      : scope.kind === "saved"
        ? "/favourites"
        : undefined;
  const m = user.role === "investor" ? user.mandate : undefined;
  const facts = {
    about: scope.kind === "saved" ? "the investor's favourites (deals they saved)" : "the property the investor is looking at",
    mandate: m ? describeMandate(m) : null,
    confidentialSavedNotShown: locked,
    rows: open.slice(0, 6).map((l) => ({
      ...row(l.property, l.fits, true),
      highlights: l.property.highlights.slice(0, 4),
      mandateCheck: m ? statedCriteria(mandateFit(l.property, m), m) : null,
    })),
  };

  let reply: string | null = null;
  if (aiConfigured()) reply = await respondAbout(req, facts);
  const result: AssistantResponse = {
    reply: reply ?? aboutTemplate(facts, aiConfigured()),
    source: reply ? "ai" : "fallback",
    href,
    count: open.length,
    stay: !href?.startsWith("/compare"),
  };
  return result;
}

type AboutFacts = {
  about: string;
  mandate: string | null;
  confidentialSavedNotShown: number;
  rows: (ReturnType<typeof row> & { highlights: string[]; mandateCheck: Partial<ReturnType<typeof mandateFit>> | null })[];
};

/** Drops mandate criteria the investor left open, so "meets your any-tenure criterion" can't appear. */
function statedCriteria(fit: ReturnType<typeof mandateFit>, m: Mandate): Partial<ReturnType<typeof mandateFit>> {
  const out: Partial<ReturnType<typeof mandateFit>> = {};
  if (m.regions.length) out.region = fit.region;
  if (m.assetClasses.length) out.assetClass = fit.assetClass;
  if (m.dealSizeMin != null || m.dealSizeMax != null) out.size = fit.size;
  if (m.minYield != null) out.yield = fit.yield;
  if (m.freeholdOnly) out.tenure = fit.tenure;
  return out;
}

async function respondAbout(req: AssistantRequest, facts: AboutFacts) {
  const several = facts.rows.length > 1;
  const system = `You are the assistant in Knight Frank's private investment portal. You are talking directly to a professional property investor: call them "you".
DATA lists ${facts.about}. Answer their message using ONLY DATA.
Rules:
- Never invent properties, figures, tenants or facts. Copy figures exactly as written in DATA, with no added spaces ("€92m", "6.80%").
- When asked why to choose a deal or whether it is good: give the case from its figures and highlights, and say how it fits your mandate. "mandateCheck" lists only the criteria you set; true means met. If one is not met, say which. Do not mention criteria that aren't listed, and never write the words mandateCheck, fitsMandate or DATA.
- Be balanced: if DATA shows a real point to weigh (leasehold tenure, a WAULT under 5 years, a mandate criterion not met, or a key figure not stated), mention it in one line. If there is none, don't invent one; a long WAULT is a strength, not a risk. Do not tell them to buy; end by saying their Knight Frank advisor can help with next steps, in a few words. You cannot book calls or contact anyone yourself: never offer to.
${several ? "- Several deals: one line per deal, each starting with its name, then one line on the main trade-off between them." : "- One deal: start with its name, then two or three short lines."}
- A yield with basis "gross (calculated)" is a gross yield; say so. Otherwise just call it the yield.
${facts.confidentialSavedNotShown ? `- Mention that ${facts.confidentialSavedNotShown} saved deal(s) are confidential and need an NDA before they can be discussed.
` : ""}- Plain text, at most ${several ? 110 : 80} words. Lines may start with "- ". No headings, no bold or other markdown, no emojis. British English.`;
  const data = { ...facts, confidentialSavedNotShown: undefined };
  const text = await chat(
    [
      { role: "system", content: system },
      { role: "user", content: `MESSAGE: ${req.message}\n\nDATA: ${JSON.stringify(data)}` },
    ],
    { job: "smart", maxTokens: 1000, effort: "low" },
  );
  return tidy(text);
}

/** Tidies what the model sometimes adds despite the rules: bold markers and "€92 m". */
function tidy(text: string | null) {
  if (!text) return null;
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(\d) (m|bn)\b/g, "$1$2")
    .replace(/(\d) %/g, "$1%")
    .replace(/\bWALT\b|\bWault\b/g, "WAULT")
    // The portal calls it "Favourites" now.
    .replace(/\bshortlisted\b/gi, "saved")
    .replace(/\bshortlists?\b/gi, "favourites")
    .trim();
}

/** The built-in answer when no AI is available: the figures and the mandate check. */
function aboutTemplate(facts: AboutFacts, aiFailed: boolean) {
  const names: Record<string, string> = { region: "region", assetClass: "asset class", size: "deal size", yield: "yield", tenure: "tenure" };
  const lines = facts.rows.map((r) => {
    const check = r.mandateCheck ? Object.entries(r.mandateCheck) : [];
    const missed = check.filter(([, ok]) => !ok).map(([k]) => names[k]);
    const fit = !check.length
      ? ""
      : missed.length
        ? ` Meets ${check.length - missed.length} of ${check.length} mandate criteria (not: ${missed.join(", ")}).`
        : " Meets every part of your mandate.";
    return `- ${r.name}, ${r.location}: ${r.price}, ${r.yield}${r.yieldBasis?.startsWith("gross") ? " gross" : ""} yield, ${r.tenure}, WAULT ${r.wault}.${fit}`;
  });
  const parts = [facts.rows.length === 1 ? "Here are the key facts:" : `Your ${facts.rows.length} saved deals:`, ...lines];
  if (facts.rows[0]?.highlights.length && facts.rows.length === 1) parts.push(`Highlights: ${facts.rows[0].highlights.join("; ")}.`);
  if (facts.confidentialSavedNotShown) parts.push(`${facts.confidentialSavedNotShown} saved confidential deal(s) need an NDA first.`);
  if (aiFailed) console.warn("assistant: AI reply failed, used the built-in summary");
  return parts.join("\n");
}

/** "Europe; Industrial & Logistics; €50m–€200m; yield ≥ 6%" */
function describeMandate(m: Mandate) {
  const money = (v: number) => formatMoney(v * 1e6, m.currency);
  const size =
    m.dealSizeMin != null && m.dealSizeMax != null
      ? `${money(m.dealSizeMin)}–${money(m.dealSizeMax)}`
      : m.dealSizeMax != null
        ? `up to ${money(m.dealSizeMax)}`
        : m.dealSizeMin != null
          ? `from ${money(m.dealSizeMin)}`
          : "any size";
  return [
    m.regions.length ? m.regions.map(regionLabel).join(", ") : "",
    m.assetClasses.length ? m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") : "",
    size === "any size" ? "" : size,
    m.minYield != null ? `yield ≥ ${m.minYield}%` : "",
    m.freeholdOnly ? "freehold only" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

// ─── Step 1: message → filters ──────────────────────────────────────────────

async function understand(
  req: AssistantRequest,
  prev: Filters,
  d: FilterDefaults,
  countries: string[],
): Promise<Intent | null> {
  const system = `You turn an investor's message into search filters for Knight Frank's commercial property portal.
Reply with ONE JSON object and nothing else:
{"action": "search" | "compare" | "answer" | "contact" | "other", "filters": { ... }}

action:
- "search": find or refine listings (the default).
- "compare": the user wants to compare deals ("compare them", "compare the top 3 ...").
- "answer": a question about the current results ("why is this yield higher?", "which is cheapest?"). Keep the current filters unless the question changes them.
- "contact": the user wants to speak to someone, arrange a call or meeting, gives a time for one, or asks whether one is booked.
- "other": anything that isn't about the property listings (greetings, small talk, general knowledge, account questions). Filters don't matter for "contact" or "other".

filters (omit a key to leave it unset). Return the COMPLETE filter set after this message: start from CURRENT FILTERS, change only what the user asks, and drop filters only when the user widens or starts a new search (a new region or asset class on its own means a new search: reset the others).
- regions: array of ${REGIONS.map((r) => `"${r.id}"`).join(", ")}. UK is separate from Europe.
- assets: array of ${ASSET_CLASSES.map((a) => `"${a.id}" (${a.label})`).join(", ")}. Logistics, warehouses and data centres are "industrial".
- countries: array, only from: ${countries.join(", ")}.
- q: free-text keywords ONLY for a property name, city, street, tenant, or a type narrower than its asset class (e.g. "Manchester", "data centre", "cold storage", "care home", "student housing"). Never put asset-class words (logistics, warehouse, industrial, office, retail, hotel, mixed use), regions, countries or numbers here. For a narrower type, also set its asset class ("data centres" → assets ["industrial"], q "data centre").
- currency: one of ${["EUR", "GBP", "USD", "AED", "SAR", "SGD", "HKD", "JPY", "AUD"].join(", ")}. The currency the user's prices are in (€ → EUR, £ → GBP, $ → USD). Default ${d.ccy}.
- minPrice, maxPrice: numbers in MILLIONS of that currency ("€150m" → 150, "AED 1.2bn" → 1200).
- minYield, maxYield: percentages ("above 6.5%" → minYield 6.5).
- tenure: "freehold" or "leasehold" ("excluding leasehold" → "freehold").
- minIncome: millions per year. minSize: square metres.
- sort: one of ${SORTS.map((s) => `"${s.id}"`).join(", ")} ("highest-yielding" → "yield-desc").
- limit: a number when the user asks for "the top N" / "the three ...".
"Income-producing" needs no filter. Do not invent filters the user did not ask for.`;

  const messages: LlmMessage[] = [
    { role: "system", content: system },
    ...req.history.slice(-6).map((t) => ({ role: t.role, content: t.text }) as LlmMessage),
    {
      role: "user",
      content: `CURRENT FILTERS: ${JSON.stringify(compactFilters(prev, d))}\n\nMESSAGE: ${req.message}`,
    },
  ];
  const text = await chat(messages, { job: "fast", json: true, maxTokens: 1500, effort: "medium" });
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as { action?: unknown; filters?: Record<string, unknown> };
    return { action: toAction(raw.action), filters: toFilters(raw.filters ?? {}, d, countries) };
  } catch {
    console.error("[assistant] could not read the AI's JSON:", text.slice(0, 200));
    return null;
  }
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

// ─── Step 3: rows → reply ───────────────────────────────────────────────────

type Facts = {
  basis: string | null;
  filters: string;
  total: number;
  lockedInResults: number;
  lockedHiddenByDetailFilters: number;
  mandateFits: number | null;
  opening: string;
  note: string;
  rows: ReturnType<typeof row>[];
};

async function respond(req: AssistantRequest, action: Intent["action"], facts: Facts) {
  const system = `You are the assistant in Knight Frank's private investment portal, writing for professional property investors.
Answer the user's message using ONLY the DATA below. The listings in DATA are the complete search results the app found; the portal is already showing them.
Rules:
- Never invent properties, figures, tenants or facts. Copy figures character for character as given in DATA (write "€74m", not "€74 m"). If something isn't in DATA, say it isn't stated.
- A yield with basis "gross (calculated)" is a gross yield; say so. Do not compare it as if it were a net initial yield without noting that.
- Do not mention off-market or confidential deals at all; the app adds that line itself. "total" may include them, so describe the listed deals rather than quoting total.
- If mandateFits is a number, say how many results fit the investor's mandate. If it is null, don't mention the mandate.
- If basis is set, the investor asked what suits their profile: say these deals are picked from their saved mandate (basis) and, in a few words, why the top ones suit it.
- If total is 0, say nothing matches and suggest which filter to relax.
- You only search and explain listings. You cannot book calls or meetings, send messages, or contact anyone: never offer to, and never say something has been arranged.
- Plain text, at most about 80 words. You may list up to 4 deals as lines starting with "- ". No headings, no bold, no emojis. British English.
- ${action === "compare" ? "The compare view is opening with the deals listed; briefly say how they differ on yield and price." : action === "answer" ? "Answer the question directly from the rows." : "Summarise what was found; name up to 3 standout deals with their yield and price."}`;
  return tidy(
    await chat(
      [
        { role: "system", content: system },
        { role: "user", content: `MESSAGE: ${req.message}\n\nDATA: ${JSON.stringify(facts)}` },
      ],
      { job: "smart", maxTokens: 900, effort: "low" },
    ),
  );
}

/** One listing as the AI sees it: published facts only (the summary only when a question needs it). */
function row(p: Property, fits: boolean, withSummary = false) {
  return {
    name: p.name,
    location: `${placeName(p)} (${regionLabel(p.region)})`,
    assetClass: assetClassLabel(p.assetClass, true),
    type: p.subType,
    priceType: priceLabel(p),
    price: formatPrice(p),
    yield: formatYieldOf(p),
    yieldBasis: p.yield == null ? null : p.yieldCalculated ? "gross (calculated)" : "net initial yield",
    income: formatIncome(p),
    size: formatSize(p) ?? "Not stated",
    tenure: p.tenure,
    wault: p.wault ? `${p.wault} years` : "Not stated",
    fitsMandate: fits,
    summary: withSummary ? p.summary?.slice(0, 220) : undefined,
    data: p.isSample ? "illustrative" : "Knight Frank tracker",
  };
}

/** "2 off-market Industrial & Logistics deals in Europe may also be relevant…": only what the locked cards show. */
function offMarketLine(n: number, f: Filters) {
  if (!n) return "";
  const what = f.assets.length ? `${f.assets.map((a) => assetClassLabel(a, true)).join(" or ")} ` : "";
  const where = f.regions.length ? ` in ${f.regions.map(regionLabel).join(" or ")}` : "";
  return `${n} off-market ${what}${n === 1 ? "deal" : "deals"}${where} may also be relevant. Their details are released after you sign an NDA.`;
}

// "Taking my profile into account, which would you suggest?", "what suits my
// mandate?", "any recommendations for me?". A message that names its own
// region, asset class, price or yield is an ordinary search instead.
const PROFILE_WORDS =
  /\b(my (investment )?(profile|mandate|criteria|preferences|requirements|strategy)|based on (me|my)|for me|suits? me|suitable for me|(would|do|can|could) you (suggest|recommend)|recommend(ation)?s?|what should i (buy|invest in|look at))\b/;

function mandateSearch(req: AssistantRequest, m: Mandate, d: FilterDefaults): Filters | null {
  if (!PROFILE_WORDS.test(req.message.toLowerCase())) return null;
  const own = parseMessage(req.message, parseFilters(new URLSearchParams(""), d), d).filters;
  const namesItsOwn =
    own.regions.length || own.assets.length || own.minYield != null || own.minPrice != null || own.maxPrice != null || own.tenure;
  if (namesItsOwn) return null;
  return { ...parseFilters(new URLSearchParams(mandateQuery(m)), d), sort: "match" };
}

/** The built-in reply when no AI is available: built only from the results. */
function templateReply(action: Intent["action"], facts: Facts, aiFailed: boolean) {
  const parts: string[] = [];
  if (action === "answer") {
    parts.push("I can only answer detailed questions when the AI service is available. Here are the current results.");
  }
  if (facts.basis) parts.push(`Based on your mandate (${facts.basis}):`);
  if (facts.total === 0) {
    parts.push(`Nothing matches ${facts.filters}. Try widening the yield or price range, or another region.`);
  } else {
    parts.push(`${facts.total} ${facts.total === 1 ? "opportunity matches" : "opportunities match"} ${facts.filters}.`);
    const top = facts.rows
      .slice(0, 3)
      .map((r) => `${r.name} (${r.yield}${r.yieldBasis?.startsWith("gross") ? " gross" : ""}, ${r.price})`);
    if (top.length && action !== "answer") parts.push(`${action === "compare" ? "Comparing" : "Top"}: ${top.join("; ")}.`);
    if (facts.mandateFits) parts.push(`${facts.mandateFits} of these fit your mandate.`);
  }
  const locked = facts.lockedInResults + facts.lockedHiddenByDetailFilters;
  if (locked) parts.push(`${locked} further off-market ${locked === 1 ? "deal needs" : "deals need"} an NDA.`);
  if (facts.note) parts.push(facts.note);
  if (aiFailed) console.warn("assistant: AI reply failed, used the built-in summary");
  return parts.join(" ");
}

/** "Industrial & Logistics in Europe, yield ≥ 6%, up to €150m, freehold, top 3 by highest yield" */
export function describeFilters(f: Filters) {
  const what = f.assets.length ? f.assets.map((a) => assetClassLabel(a, true)).join(" or ") : "all asset classes";
  const where = f.countries.length
    ? f.countries.join(", ")
    : f.regions.length
      ? f.regions.map(regionLabel).join(" or ")
      : "all regions";
  const bits = [`${what} in ${where}`];
  if (f.q) bits.push(`matching "${f.q}"`);
  if (f.minYield != null) bits.push(`yield ≥ ${f.minYield}%`);
  if (f.maxYield != null) bits.push(`yield ≤ ${f.maxYield}%`);
  const m = (v: number) => formatMoney(v * 1e6, f.ccy);
  if (f.minPrice != null && f.maxPrice != null) bits.push(`${m(f.minPrice)}–${m(f.maxPrice)}`);
  else if (f.maxPrice != null) bits.push(`up to ${m(f.maxPrice)}`);
  else if (f.minPrice != null) bits.push(`from ${m(f.minPrice)}`);
  if (f.tenure) bits.push(f.tenure);
  if (f.minIncome != null) bits.push(`income ≥ ${m(f.minIncome)}`);
  if (f.limit) bits.push(`top ${f.limit}${f.sort !== "match" && f.sort !== "newest" ? ` by ${SORTS.find((s) => s.id === f.sort)?.label.toLowerCase()}` : ""}`);
  return bits.join(", ");
}
