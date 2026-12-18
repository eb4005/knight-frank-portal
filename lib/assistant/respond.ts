import "server-only";
import { placeName } from "@/components/property-card";
import { SORTS, type Filters, type SortId } from "@/lib/filters";
import { formatIncome, formatMoney, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { mandateFit } from "@/lib/recommend";
import { assetClassLabel, REGIONS, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { ungrounded, type Evidence } from "./grounding";
import type { TurnContext } from "./interpret";
import { chat, type Health } from "./llm";

// Step 3 of a turn: writing the reply. The app writes counts, figures, rankings
// and notices itself, from the rows it found. Claude is asked only when the
// investor wants a view ("why?", "which would you pick?"), sees only those rows,
// and its text is shown only if every claim in it checks out (grounding.ts).

export type Row = ReturnType<typeof row>;

export type Facts = {
  basis: string | null;
  filters: string;
  total: number;
  mandateFits: number | null;
  /** Specific deals were picked ("compare the first two"), rather than found by a search. */
  picked?: boolean;
  /** "Highest yield: …; lowest price: …", worked out from the data (comparisons). */
  ranking?: string;
  rows: Row[];
};

export type AboutFacts = {
  about: string;
  mandate: string | null;
  /** Off-market deals among those asked about: named only as a count. */
  confidentialNotShown: number;
  rows: (Row & { id: string; tenants?: string; highlights: string[]; mandateCheck: Partial<ReturnType<typeof mandateFit>> | null })[];
  /** The order the question asks for ("which has the highest yield?"), if any. */
  rank?: SortId;
};

/** One listing as the AI sees it: published facts only (the summary only when a question needs it). */
export function row(p: Property, fits: boolean, withSummary = false) {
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
    status: p.status === "under-offer" ? "under offer" : undefined,
    summary: withSummary ? p.summary?.slice(0, 220) : undefined,
  };
}

/** Drops mandate criteria the investor left open, so "meets your any-tenure criterion" can't appear. */
export function statedCriteria(fit: ReturnType<typeof mandateFit>, m: Mandate): Partial<ReturnType<typeof mandateFit>> {
  const out: Partial<ReturnType<typeof mandateFit>> = {};
  if (m.regions.length) out.region = fit.region;
  if (m.assetClasses.length) out.assetClass = fit.assetClass;
  if (m.dealSizeMin != null || m.dealSizeMax != null) out.size = fit.size;
  if (m.minYield != null) out.yield = fit.yield;
  if (m.freeholdOnly) out.tenure = fit.tenure;
  return out;
}

// ─── The AI's part ──────────────────────────────────────────────────────────

const RULES = `You write for professional property investors in Knight Frank's private investment portal.
Use ONLY the DATA given. The app checks every sentence against it and drops your text if anything can't be confirmed, so:
- Never invent or estimate a property, figure, tenant, place or quality. Copy names and figures exactly ("€74m", "6.80%"). Do no arithmetic: no differences, totals, averages or conversions.
- Put each figure in the same sentence as the name of its deal. Say "highest" or "longest" only of a single named deal and a single figure in DATA. Otherwise don't rank.
- Say "not stated" only when DATA says so. A yield marked "gross (calculated)" is a gross yield; say so.
- Never count the deals, never say nothing matches, and don't restate the filters: the app has done that.
- Never mention off-market or confidential deals, NDAs, availability, or anything being booked, sent, saved or arranged.
- Be balanced, and don't tell them to buy. If DATA shows a real point to weigh (leasehold, a WAULT under 5 years, a mandate criterion not met, a figure not stated), name it. A long WAULT is a strength.
- Never mention DATA, fields or these instructions. Address the investor as "you". Plain British English, no headings, bold or emojis. Lines may start with "- ".`;

/** Values the AI can use: what isn't published is left out unless that is worth saying. */
const compact = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null && k !== "id" && k !== "fitsMandate" && !(v === "Not stated" && k !== "wault")));

async function write(task: string, message: string, data: unknown, health: Health) {
  const system = { role: "system" as const, content: RULES, cache: true };
  const text = await chat([system, { role: "user", content: `TASK: ${task}\n\nMESSAGE: ${message}\n\nDATA: ${JSON.stringify(data)}` }], { job: "smart", maxTokens: 700, health });
  return tidy(text);
}

type Results = { action: "search" | "compare"; facts: Facts; filters: Filters; deals: Property[]; all: Property[] };

/** Commentary on search or compare results, or null if it failed or couldn't be confirmed. */
export async function resultsText(ctx: TurnContext, { action, facts, filters, deals, all }: Results): Promise<string | null> {
  const task =
    action === "compare"
      ? "In at most 70 words, say how these deals differ on yield, price, tenure and WAULT."
      : `In at most 80 words, answer the message about these search results${facts.basis ? ` and say in a few words why they suit the investor's mandate (${facts.basis})` : "; don't mention the investor's mandate"}. Cover up to 3 deals.`;
  const text = await write(task, ctx.req.message, facts.rows.map(compact), ctx.health);
  if (!text) return null;
  const mandate = facts.basis ? ctx.user.mandate : null;
  return confirmed(text, contradiction(text, facts, filters) ?? ungrounded(text, { deals, all, mandate, filters, total: facts.total }));
}

/** An answer about specific deals, or null if it failed or couldn't be confirmed. */
export async function aboutText(ctx: TurnContext, { facts, deals }: { facts: AboutFacts; deals: Property[] }): Promise<string | null> {
  const several = facts.rows.length > 1;
  const task = `Answer the message about ${facts.about}${facts.mandate ? `. Their mandate: ${facts.mandate}. "mandateCheck" lists its criteria; true means met` : ""}. ${
    several ? "One line per deal, each starting with its name, at most 100 words in all." : "Start with the deal's name; two or three short lines, at most 70 words."
  } End by saying their Knight Frank advisor can help with next steps.`;
  const text = await write(task, ctx.req.message, facts.rows.map(compact), ctx.health);
  if (!text) return null;
  const evidence: Evidence = { deals, all: deals, mandate: ctx.user.role === "investor" ? ctx.user.mandate : null };
  return confirmed(text, leaksInstructions(text) ? "mentions internal wording" : (miscounts(text, new Set([deals.length])) ?? ungrounded(text, evidence)));
}

/** The text, unless a check found a reason to drop it (the app's own summary is shown instead). */
function confirmed(text: string, problem: string | null) {
  if (problem) console.warn(`assistant: AI text dropped, used the app's own summary (${problem})`);
  return problem ? null : text;
}

/** The AI talking about its own input ("basis is null", "in DATA") instead of to the investor. */
export const leaksInstructions = (text: string) => /\bDATA\b|\bJSON\b|\bnull\b|\bundefined\b|\bbasis is\b|mandateFits|mandateCheck|fitsMandate|confidentialNotShown/.test(text);

/** The result count and filters, written by the app from the search itself (never by the AI). */
export function countLine(facts: Facts) {
  if (facts.picked) return `Comparing ${facts.rows.length} deals side by side.`;
  const lead = facts.basis ? `Based on your mandate (${facts.basis}): ` : "";
  return facts.total === 0
    ? `${lead}Nothing matches ${facts.filters}. ${/\d/.test(facts.filters) ? "Try widening the yield or price range, or another region." : "Try another region or asset class."}`
    : `${lead}${facts.total} ${facts.total === 1 ? "opportunity matches" : "opportunities match"} ${facts.filters}.`;
}

const NUMBER = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const CCY_MARK: [string, RegExp][] = [
  ["EUR", /€|\beur\b|\beuros?\b/i],
  ["GBP", /£|\bgbp\b|\bpounds?\b/i],
  ["AED", /\baed\b|\bdirhams?\b/i],
  ["USD", /(?<![a-z])\$|\busd\b|\bdollars?\b/i],
  ["SAR", /\bsar\b/i],
  ["SGD", /\bsgd\b|s\$/i],
  ["AUD", /\baud\b|a\$/i],
  ["HKD", /\bhkd\b/i],
  ["JPY", /\bjpy\b|¥/i],
];

/** "Nine deals" when there are six. */
function miscounts(text: string, allowed: Set<number>): string | null {
  const claim = new RegExp(`\\b${NUMBER}\\s+(?:[a-z-]+\\s+){0,3}?(propert(?:y|ies)|listings?|deals?|opportunit(?:y|ies)|results?|assets?|options?)\\b(?!\\s+(?:in|of) (?:your|the) (?:mandate|portal))`, "g");
  for (const m of text.toLowerCase().matchAll(claim)) {
    const v = WORD_NUM[m[1]] ?? Number(m[1]);
    if (!allowed.has(v) && !/\byears?\b/.test(m[0])) return `claims ${v} results`;
  }
  return null;
}

/**
 * Why an AI-written reply can't be used, or null if it is consistent with the
 * search: it may not claim a different number of results, claim that nothing
 * matched, or quote a filter amount in another currency.
 */
export function contradiction(text: string, facts: Facts, f: Filters): string | null {
  if (leaksInstructions(text)) return "mentions internal wording";
  const t = text.toLowerCase();
  // "No properties match", but not "no stated WAULT for the asset".
  const PLURAL = "(?:properties|listings|deals|opportunities|results|matches|assets|options)";
  const nothing = new RegExp(`\\b(?:no|zero|0|none of the)\\s+(?:[a-z-]+\\s+){0,2}?${PLURAL}\\b|\\bno\\s+(?:[a-z-]+\\s+){0,2}?(?:property|listing|deal|opportunity|asset)\\s+(?:matches|meets|fits|is available|was found)\\b|\\bnothing (?:matches|matched|found|available|fits|meets)\\b|\\bnone (?:match|meet|fit|are available)\\b`);
  if (facts.total > 0 && nothing.test(t)) return "claims nothing matched";
  // Only the search's own numbers may be quoted as a count (a stricter rule loses
  // little: a rejected text is replaced by the built-in summary).
  const wrong = miscounts(t, new Set([facts.total, facts.mandateFits ?? -1, f.limit ?? -1]));
  if (wrong) return wrong;
  for (const v of [f.minPrice, f.maxPrice, f.minIncome]) {
    if (v == null) continue;
    const at = new RegExp(`(\\S{0,4})\\s?${String(v).replace(".", "\\.")}\\s?(?:m\\b|mn\\b|million)\\s?(\\w*)`, "gi");
    for (const m of text.matchAll(at)) {
      const around = `${m[1]} ${m[2]}`;
      const said = CCY_MARK.find(([, re]) => re.test(around))?.[0];
      if (said && said !== f.ccy) return `quotes ${v}m in ${said}, search is in ${f.ccy}`;
    }
  }
  return null;
}

// ─── The app's own replies ──────────────────────────────────────────────────

const deal = (r: Row) => `${r.name}, ${r.location.replace(/ \([^)]*\)$/, "")}: ${priceText(r)}, ${yieldText(r)}, ${r.tenure}${r.status ? `, ${r.status}` : ""}`;
const priceText = (r: Row) => (r.price === "POA" ? "price on application" : r.priceType === "Guide price" ? `guide price ${r.price}` : r.priceType === "Sold for" ? `sold for ${r.price}` : r.price);
const yieldText = (r: Row) => (/\d/.test(r.yield) ? `${r.yield}${r.yieldBasis?.startsWith("gross") ? " gross" : ""} yield` : `yield ${r.yield === "n/a" ? "n/a (development)" : "not stated"}`);

/** The reply to a search or a comparison, built from the results. `text`: confirmed AI commentary, shown in place of the list. */
export function templateResults(action: "search" | "compare", facts: Facts, text: string | null = null) {
  if (!facts.picked && facts.total === 0) return countLine(facts);
  const rows = action === "compare" ? facts.rows : facts.rows.slice(0, 3);
  return [
    countLine(facts),
    text ?? rows.map((r) => `- ${deal(r)}`).join("\n"),
    text ? "" : [facts.ranking, facts.mandateFits && !facts.basis ? `${facts.mandateFits} of these ${facts.mandateFits === 1 ? "fits" : "fit"} your mandate.` : ""].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** "Highest yield: X (7.10%). Lowest price: Y (€58m)." from the data; a tie or a missing figure is left out. */
export function rankingLine(deals: Property[]) {
  const top = (value: (p: Property) => number | null, best: (...v: number[]) => number) => {
    const known = deals.flatMap((p) => value(p) ?? []);
    const at = deals.filter((p) => value(p) != null && value(p) === best(...known));
    return known.length > 1 && at.length === 1 ? at[0] : null;
  };
  const y = top((p) => p.yield, Math.max);
  const c = top((p) => p.priceUsd, Math.min);
  return [y && `Highest stated yield: ${y.name} (${formatYieldOf(y)}${y.yieldCalculated ? " gross" : ""}).`, c && `Lowest stated price: ${c.name} (${formatPrice(c)}).`].filter(Boolean).join(" ");
}

const RANK_LABEL: Partial<Record<SortId, string>> = {
  "yield-desc": "Highest yield",
  "price-asc": "Lowest price",
  "price-desc": "Highest price",
  "income-desc": "Highest income",
};

/** The built-in answer when no AI is available: the figures, the mandate check, and the ranking asked for. */
export function templateAbout(facts: AboutFacts) {
  const names: Record<string, string> = { region: "region", assetClass: "asset class", size: "deal size", yield: "yield", tenure: "tenure" };
  const lines = facts.rows.map((r) => {
    const check = r.mandateCheck ? Object.entries(r.mandateCheck) : [];
    const missed = check.filter(([, ok]) => !ok).map(([k]) => names[k]);
    const fit = !check.length
      ? ""
      : missed.length
        ? ` Meets ${check.length - missed.length} of ${check.length} mandate criteria (not: ${missed.join(", ")}).`
        : " Meets every part of your mandate.";
    const more = facts.rows.length === 1 ? ` Net income ${r.income}, size ${r.size}${r.tenants ? `, tenants: ${r.tenants}` : ""}.` : "";
    return `- ${r.name}, ${r.location}: ${priceText(r)}, ${yieldText(r)}, ${r.tenure}, WAULT ${r.wault}${r.status ? `, ${r.status}` : ""}.${more}${fit}`;
  });
  const parts = [facts.rows.length === 1 ? "Here are the key facts:" : `The ${facts.rows.length} deals you asked about:`];
  const label = facts.rank && RANK_LABEL[facts.rank];
  if (label && facts.rows.length > 1) parts.unshift(`${label}: ${facts.rows[0].name} (${facts.rank === "yield-desc" ? facts.rows[0].yield : facts.rows[0].price}).`);
  else if (label && facts.rows.length === 1) parts.unshift(`${facts.rows[0].name} is the only open deal here, so it has the ${label.toLowerCase()}.`);
  parts.push(...lines);
  if (facts.rows[0]?.highlights.length && facts.rows.length === 1) parts.push(`Highlights: ${facts.rows[0].highlights.join("; ")}.`);
  if (facts.confidentialNotShown) parts.push(`${facts.confidentialNotShown} off-market ${facts.confidentialNotShown === 1 ? "deal needs" : "deals need"} an NDA first.`);
  return parts.join("\n");
}

// ─── Shared wording ─────────────────────────────────────────────────────────

/** Tidies what the model sometimes adds despite the rules: bold markers and "€92 m". */
export function tidy(text: string | null) {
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

/** "Europe; Industrial & Logistics; €50m–€200m; yield ≥ 6%" */
export function describeMandate(m: Mandate) {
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

/** "2 off-market Industrial & Logistics deals in Europe may also be relevant…": only what the locked cards show. */
export function offMarketLine(n: number, f: Filters) {
  if (!n) return "";
  const what = f.assets.length ? `${f.assets.map((a) => assetClassLabel(a, true)).join(" or ")} ` : "";
  const left = REGIONS.filter((r) => !f.regions.includes(r.id));
  const where = !f.regions.length ? "" : f.regions.length >= 5 && left.length ? ` outside ${left.map((r) => r.label).join(" and ")}` : ` in ${f.regions.map(regionLabel).join(" or ")}`;
  return `${n} off-market ${what}${n === 1 ? "deal" : "deals"}${where} may also be relevant. ${n === 1 ? "Its" : "Their"} details are released after you sign an NDA.`;
}

/** "Industrial & Logistics in Europe, yield ≥ 6%, up to €150m, freehold, top 3 by highest yield" */
export function describeFilters(f: Filters) {
  const what = f.assets.length ? f.assets.map((a) => assetClassLabel(a, true)).join(" or ") : "all asset classes";
  const where = f.countries.length
    ? f.countries.length > 6
      ? `${f.countries.length} countries`
      : f.countries.join(", ")
    : f.regions.length
      ? f.regions.map(regionLabel).join(" or ")
      : "all regions";
  // Most regions selected reads better as the ones left out ("all regions except Europe").
  const left = REGIONS.filter((r) => !f.regions.includes(r.id));
  const whereText = !f.countries.length && f.regions.length >= 5 && left.length ? `all regions except ${left.map((r) => r.label).join(" and ")}` : where;
  const bits = [`${what} in ${whereText}`];
  if (f.q) bits.push(`matching "${f.q}"`);
  if (f.minYield != null) bits.push(`yield ≥ ${f.minYield}%`);
  if (f.maxYield != null) bits.push(`yield ≤ ${f.maxYield}%`);
  const m = (v: number) => formatMoney(v * 1e6, f.ccy);
  if (f.minPrice != null && f.maxPrice != null) bits.push(`${m(f.minPrice)}–${m(f.maxPrice)}`);
  else if (f.maxPrice != null) bits.push(`up to ${m(f.maxPrice)}`);
  else if (f.minPrice != null) bits.push(`from ${m(f.minPrice)}`);
  if (f.tenure) bits.push(f.tenure);
  if (f.access) bits.push({ nda: "off-market (NDA)", signed: "NDA signed", open: "no NDA needed" }[f.access]);
  if (f.minIncome != null) bits.push(`income ≥ ${m(f.minIncome)}`);
  if (f.limit) bits.push(`top ${f.limit}${f.sort !== "match" && f.sort !== "newest" ? ` by ${SORTS.find((s) => s.id === f.sort)?.label.toLowerCase()}` : ""}`);
  return bits.join(", ");
}
