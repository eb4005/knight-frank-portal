import "server-only";
import { placeName } from "@/components/property-card";
import {
  applyFilters,
  hiddenLockedCount,
  parseFilters,
  SORTS,
  toQuery,
  type FilterDefaults,
  type Filters,
  type Listing,
} from "@/lib/filters";
import { formatIncome, formatMoney, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { ASSET_CLASSES, REGIONS, assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Property, User } from "@/lib/types";
import { parseMessage } from "./fallback";
import { toAction, toFilters, type Intent } from "./intent";
import { aiConfigured, chat, type LlmMessage } from "./llm";
import type { AssistantRequest, AssistantResponse } from "./types";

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
  const cacheKey = JSON.stringify([user.id, visible, user.mandate, req.message.toLowerCase(), req.current]);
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
  const prev = parseFilters(new URLSearchParams(req.current), d);
  const countries = [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.country])))].sort();

  // 1. Understand
  let source: AssistantResponse["source"] = "fallback";
  let intent: Intent | null = null;
  if (aiConfigured()) {
    intent = await understand(req, prev, d, countries);
    if (intent) source = "ai";
  }
  const cities = [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.city])))];
  intent ??= parseMessage(req.message, prev, d, cities);

  // 2. Search (same code as the portal)
  const f = intent.filters;
  const results = applyFilters(listings, f);
  const open = results.filter((l): l is Extract<Listing, { locked: false }> => !l.locked);
  // For a name or keyword search, don't mention hidden off-market deals: "3
  // off-market deals need an NDA" after searching a name could hint it exists.
  const lockedHidden = f.q ? 0 : hiddenLockedCount(listings, f);
  const lockedInResults = f.q ? 0 : results.length - open.length;
  const portalHref = `/portal${toQuery(f, d) ? `?${toQuery(f, d)}` : ""}`;

  let href = portalHref;
  let note = "";
  if (intent.action === "compare") {
    const ids = open.slice(0, MAX_COMPARE).map((l) => l.property.id);
    if (user.role !== "investor") note = "Side-by-side comparison is part of the investor view, so the results are shown in the portal instead.";
    else if (ids.length < 2) note = "There are fewer than two open deals to compare, so the results are shown in the portal instead.";
    else href = `/compare?ids=${ids.join(",")}`;
  }

  const facts = {
    filters: describeFilters(f),
    total: results.length,
    lockedInResults,
    lockedHiddenByDetailFilters: lockedHidden,
    // Only mentioned when some results fit (a "0 fit" note on every answer is noise).
    mandateFits: user.role === "investor" && user.mandate ? open.filter((l) => l.fits).length || null : null,
    opening: href.startsWith("/compare") ? "compare view" : "portal results",
    note,
    rows: open
      .slice(0, intent.action === "answer" ? 10 : 6)
      .map((l) => row(l.property, l.fits, intent.action === "answer")),
  };

  // 3. Reply
  let reply: string | null = null;
  if (source === "ai") {
    reply = await respond(req, intent.action, { ...facts, note: "" });
    // Notices the user must see are added by the app, not left to the AI's wording.
    if (reply && note) reply = `${reply}\n\n${note}`;
  }
  reply ??= templateReply(intent.action, facts, source === "fallback" && aiConfigured());

  return { reply, href, count: results.length, source };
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
{"action": "search" | "compare" | "answer", "filters": { ... }}

action:
- "search": find or refine listings (the default).
- "compare": the user wants to compare deals ("compare them", "compare the top 3 ...").
- "answer": a question about the current results ("why is this yield higher?", "which is cheapest?"). Keep the current filters unless the question changes them.

filters (omit a key to leave it unset). Return the COMPLETE filter set after this message: start from CURRENT FILTERS, change only what the user asks, and drop filters only when the user widens or starts a new search (a new region or asset class on its own means a new search: reset the others).
- regions: array of ${REGIONS.map((r) => `"${r.id}"`).join(", ")}. UK is separate from Europe.
- assets: array of ${ASSET_CLASSES.map((a) => `"${a.id}" (${a.label})`).join(", ")}. Logistics, warehouses and data centres are "industrial".
- countries: array, only from: ${countries.join(", ")}.
- q: free-text keywords ONLY for a property name, city, street or tenant (e.g. "Manchester"). Never put asset classes, regions or numbers here.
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
- Off-market deals are confidential: you only know how many there are. "lockedInResults" are off-market deals in the results (they match the region, asset class and price band). "lockedHiddenByDetailFilters" are off-market deals in the same region and asset class whose figures (yield, tenure, income…) are confidential, so it is NOT known whether they meet the filters: say they "may be relevant" and need an NDA. Never guess their details.
- If mandateFits is a number, say how many results fit the investor's mandate. If it is null, don't mention the mandate.
- If total is 0, say nothing matches and suggest which filter to relax.
- Plain text, at most about 80 words. You may list up to 4 deals as lines starting with "- ". No headings, no bold, no emojis. British English.
- ${action === "compare" ? "The compare view is opening with the deals listed; briefly say how they differ on yield and price." : action === "answer" ? "Answer the question directly from the rows." : "Summarise what was found; name up to 3 standout deals with their yield and price."}`;
  return chat(
    [
      { role: "system", content: system },
      { role: "user", content: `MESSAGE: ${req.message}\n\nDATA: ${JSON.stringify(facts)}` },
    ],
    { job: "smart", maxTokens: 900, effort: "low" },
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
    data: p.isSample ? "sample" : "Knight Frank tracker",
  };
}

/** The built-in reply when no AI is available: built only from the results. */
function templateReply(action: Intent["action"], facts: Facts, aiFailed: boolean) {
  const parts: string[] = [];
  if (action === "answer") {
    parts.push("I can only answer detailed questions when the AI service is available. Here are the current results.");
  }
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
  if (aiFailed) parts.push("(Answered by the built-in search; the AI service didn't respond.)");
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
