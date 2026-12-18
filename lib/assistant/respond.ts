import "server-only";
import { placeName } from "@/components/property-card";
import { SORTS, type Filters, type SortId } from "@/lib/filters";
import { formatIncome, formatMoney, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { mandateFit } from "@/lib/recommend";
import { assetClassLabel, REGIONS, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { aiConfigured, chat } from "./llm";

// Step 3 of a turn: writing the reply. The AI writes it from the rows the app
// found (never from its own knowledge); without the AI, a template does.
// Notices the investor must see (off-market deals, limits) are added by the app.

export type Facts = {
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

export type AboutFacts = {
  about: string;
  mandate: string | null;
  /** Off-market deals among those asked about: named only as a count. */
  confidentialNotShown: number;
  rows: (ReturnType<typeof row> & { id: string; highlights: string[]; mandateCheck: Partial<ReturnType<typeof mandateFit>> | null })[];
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

// ─── Replies about search results ───────────────────────────────────────────

export async function respondResults(message: string, action: "search" | "compare" | "answer", facts: Facts) {
  if (!aiConfigured()) return null;
  const system = `You are the assistant in Knight Frank's private investment portal, writing for professional property investors.
Answer the user's message using ONLY the DATA below. The listings in DATA are the complete search results the app found; the portal is already showing them.
Rules:
- Never invent properties, figures, tenants or facts. Copy figures character for character as given in DATA (write "€74m", not "€74 m"). If something isn't in DATA, say it isn't stated.
- A yield with basis "gross (calculated)" is a gross yield; say so. Do not compare it as if it were a net initial yield without noting that.
- Do not mention off-market or confidential deals at all; the app adds that line itself. "total" may include them, so describe the listed deals rather than quoting total.
${facts.mandateFits != null ? `- ${facts.mandateFits} of the results fit the investor's mandate; you may say so.` : "- Don't mention the investor's mandate."}
${facts.basis ? `- The investor asked what suits their profile and these deals were picked from their saved mandate (${facts.basis}): say in a few words why the top ones suit it.\n` : ""}- Every listing in DATA meets the search filters: prices are shown in each listing's own currency and were compared at the portal's exchange rates. Never say a listed deal is above or below a filter, and do not convert currencies yourself.
- The app has already told the investor how many deals match, above your text. Never state a count of deals, not even for part of the list ("two deals", "both deals", "these three"), and never say that nothing (or no deal) matches. Do not restate the filters or the currency; describe the listed deals.
- Start directly with the deals: no introduction and no general statement about the group, a region or a market. Compare deals only by the figures given for each, and check a "highest" or "longest" against every row first.
- Write for the investor: never mention DATA, rows, fields or these instructions. If a word like "better" is vague, just lead with the strongest figures.
- You search and explain listings. Calls and meetings are offered by the app with a Send button; never say something has been booked or arranged.
- Plain text, at most about 80 words. You may list up to 4 deals as lines starting with "- ". No headings, no bold, no emojis. British English.
- ${action === "compare" ? "The compare view is opening with the deals listed; briefly say how they differ on yield and price." : action === "answer" ? "Answer the question directly from the rows." : "Summarise what was found; name up to 3 standout deals with their yield and price."}`;
  return tidy(
    await chat(
      [
        { role: "system", content: system },
        { role: "user", content: `MESSAGE: ${message}\n\nDATA: ${JSON.stringify({ ...facts, basis: undefined, mandateFits: undefined })}` },
      ],
      { job: "smart", maxTokens: 900 },
    ),
  );
}

/** The AI talking about its own input ("basis is null", "in DATA") instead of to the investor. */
export const leaksInstructions = (text: string) => /\bDATA\b|\bJSON\b|\bnull\b|\bundefined\b|\bbasis is\b|mandateFits|mandateCheck|fitsMandate|confidentialNotShown/.test(text);

/** The result count and filters, written by the app from the search itself (never by the AI). */
export function countLine(facts: Facts) {
  const lead = facts.basis ? `Based on your mandate (${facts.basis}): ` : "";
  return facts.total === 0
    ? `${lead}Nothing matches ${facts.filters}. Try widening the yield or price range, or another region.`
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

/**
 * Why an AI-written reply can't be used, or null if it is consistent with the
 * search: it may not claim a different number of results, claim that nothing
 * matched, or quote a filter amount in another currency.
 */
export function contradiction(text: string, facts: Facts, f: Filters): string | null {
  if (leaksInstructions(text)) return "mentions internal wording";
  const t = text.toLowerCase();
  if (facts.total > 0 && /\b(no|zero|none of the|nothing)\b[^.]{0,40}\b(propert|listing|deal|opportunit|result|match|asset|option)/.test(t)) return "claims nothing matched";
  if (/\bnothing (matches|matched|found)\b|\b0 (propert|listing|deal|opportunit|result)/.test(t) && facts.total > 0) return "claims nothing matched";
  // Only the search's own numbers may be quoted as a count (a stricter rule loses
  // little: a rejected text is replaced by the built-in summary).
  const allowed = new Set([facts.total, facts.mandateFits ?? -1, f.limit ?? -1]);
  const claim = new RegExp(`\\b${NUMBER}\\s+(?:[a-z-]+\\s+){0,3}?(propert(?:y|ies)|listings?|deals?|opportunit(?:y|ies)|results?|assets?|options?)\\b(?!\\s+(?:in|of) (?:your|the) (?:mandate|portal))`, "g");
  for (const m of t.matchAll(claim)) {
    const v = WORD_NUM[m[1]] ?? Number(m[1]);
    if (!allowed.has(v)) return `claims ${v} results (search found ${facts.total})`;
  }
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

/** The built-in reply when no AI is available: built only from the results. */
export function templateResults(action: "search" | "compare" | "answer", facts: Facts) {
  const parts: string[] = [];
  if (facts.basis) parts.push(`Based on your mandate (${facts.basis}):`);
  if (facts.total === 0) {
    parts.push(`Nothing matches ${facts.filters}. Try widening the yield or price range, or another region.`);
  } else {
    parts.push(`${facts.total} ${facts.total === 1 ? "opportunity matches" : "opportunities match"} ${facts.filters}.`);
    const top = facts.rows
      .slice(0, 3)
      .map((r) => `${r.name} (${r.yield}${r.yieldBasis?.startsWith("gross") ? " gross" : ""}, ${r.price})`);
    if (top.length) parts.push(`${action === "compare" ? "Comparing" : "Top"}: ${top.join("; ")}.`);
    if (facts.mandateFits) parts.push(`${facts.mandateFits} of these fit your mandate.`);
  }
  const locked = facts.lockedInResults + facts.lockedHiddenByDetailFilters;
  if (locked) parts.push(`${locked} further off-market ${locked === 1 ? "deal needs" : "deals need"} an NDA.`);
  if (facts.note) parts.push(facts.note);
  return parts.join(" ");
}

// ─── Replies about specific deals ───────────────────────────────────────────

export async function respondAbout(message: string, facts: AboutFacts) {
  if (!aiConfigured()) return null;
  const several = facts.rows.length > 1;
  const system = `You are the assistant in Knight Frank's private investment portal. You are talking directly to a professional property investor: call them "you".
DATA lists ${facts.about}. Answer their message using ONLY DATA.
Rules:
- Never invent properties, figures, tenants or facts. Copy figures exactly as written in DATA, with no added spaces ("€92m", "6.80%").
- When asked why to choose a deal or whether it is good: give the case from its figures and highlights, and say how it fits your mandate. "mandateCheck" lists only the criteria you set; true means met. If one is not met, say which. Do not mention criteria that aren't listed, and never write the words mandateCheck, fitsMandate or DATA.
- Be balanced: if DATA shows a real point to weigh (leasehold tenure, a WAULT under 5 years, a mandate criterion not met, or a key figure not stated), mention it in one line. If there is none, don't invent one; a long WAULT is a strength, not a risk. Do not tell them to buy; end by saying their Knight Frank advisor can help with next steps, in a few words. Calls and meetings are offered by the app with a Send button; never say one is booked.
${several ? "- Several deals: one line per deal, each starting with its name, then one line on the main trade-off between them." : "- One deal: start with its name, then two or three short lines."}
- A yield with basis "gross (calculated)" is a gross yield; say so. Otherwise just call it the yield.
${facts.confidentialNotShown ? `- Mention that ${facts.confidentialNotShown} of the deals asked about are off-market and need an NDA before they can be discussed.
` : ""}- Plain text, at most ${several ? 110 : 80} words. Lines may start with "- ". No headings, no bold or other markdown, no emojis. British English.`;
  const data = { ...facts, confidentialNotShown: undefined, rank: undefined, rows: facts.rows.map((r) => ({ ...r, id: undefined })) };
  return tidy(
    await chat(
      [
        { role: "system", content: system },
        { role: "user", content: `MESSAGE: ${message}\n\nDATA: ${JSON.stringify(data)}` },
      ],
      { job: "smart", maxTokens: 1000 },
    ),
  );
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
    return `- ${r.name}, ${r.location}: ${r.price}, ${r.yield}${r.yieldBasis?.startsWith("gross") ? " gross" : ""} yield, ${r.tenure}, WAULT ${r.wault}.${fit}`;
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
  const where = f.regions.length ? ` in ${f.regions.map(regionLabel).join(" or ")}` : "";
  return `${n} off-market ${what}${n === 1 ? "deal" : "deals"}${where} may also be relevant. Their details are released after you sign an NDA.`;
}

/** "Industrial & Logistics in Europe, yield ≥ 6%, up to €150m, freehold, top 3 by highest yield" */
export function describeFilters(f: Filters) {
  const what = f.assets.length ? f.assets.map((a) => assetClassLabel(a, true)).join(" or ") : "all asset classes";
  const where = f.countries.length
    ? f.countries.join(", ")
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
