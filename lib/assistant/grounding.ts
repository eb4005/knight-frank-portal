import type { Filters } from "@/lib/filters";
import { formatIncome, formatMoney, formatPrice, formatSize } from "@/lib/format";
import { mandateFit } from "@/lib/recommend";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";

// Fact-checking what the AI writes. Every figure, name, place, tenure, ranking
// and "done" claim in its text is compared with the deals the app found. The
// check is strict on purpose: anything it can't confirm means the whole text is
// dropped and the app's own summary is shown instead, so a doubtful sentence
// never reaches an investor. It only ever reads deals this user may see in full.

export type Evidence = {
  /** The deals the text is about (the ones the AI was shown). */
  deals: Property[];
  /** Every open deal in the result: "the highest yield" has to be true of all of them. */
  all: Property[];
  mandate?: Mandate | null;
  filters?: Filters;
  /** Number of results the app stated, which the text may repeat. */
  total?: number;
};

type Mention = { deal: Property; start: number; end: number };
type Group = { deals: Property[]; start: number; end: number };
/** Which deal a claim is about. `every`: "both", "all of these". `known`: false when the text doesn't say. */
type Subject = { deals: Property[]; every: boolean; known: boolean };

const fold = (s: string) => s.replace(/[’‘]/g, "'").replace(/[–—]/g, "-").replace(/\u00a0/g, " ");
const squash = (s: string) => fold(s).toLowerCase().replace(/million|mn\b/g, "m").replace(/billion/g, "bn").replace(/[\s,]/g, "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const textOf = (p: Property) => fold([p.name, p.address, p.city, p.country, p.subType, p.tenants, p.strategy, p.summary, p.description, ...p.highlights].filter(Boolean).join(" | "));
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];

const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
/** Capitalised words that name no property, tenant or place in particular. */
const GENERIC = new Set(wordsOf("Knight Frank WAULT NDA CPI RPI UK US USA UAE I GLA NLA GIA POA NOI British English European Core Value Add Plus Grade Industrial Logistics Offices Office Hotels Hotel Retail Mixed Use Data Centre Centres Capital Markets"));
/** Ordinary words that can open a sentence. */
const STARTERS = new Set(
  wordsOf(
    "the a an it its this that these those both each all of with at on in for if as you your compared among while although though however note against by here one overall their there they when given but and or so also not no what which unlike because since from within highest lowest longest largest smallest cheapest income net yield yields price pricing tenure size location risk key main point points to worth weigh speak lease none nothing total every either neither before after over under rent rents tenant freehold leasehold we our consider together between despite where more most less only next",
  ),
);

/** Wording about quality or leasing that must appear in the deal's own published text. */
const QUALITIES =
  /\b(fully (?:let|occupied|leased)|single[- ](?:let|tenant)|multi[- ](?:let|tenant)|index(?:ed|ation|-linked)|cpi|rpi|guaranteed|risk-free|no risk|vacan\w+|prime|grade a|breeam|leed|new[- ]build|newly (?:built|completed)|refurbish\w*|government|investment[- ]grade|blue[- ]chip|triple[- ]net|reversion\w*|under-?rented|pre-?let|trophy)\b/gi;
const DID = "(booked|arranged|scheduled|sent|reserved|saved|added|removed|signed|unlocked|requested|notified|contacted|emailed|confirmed|submitted)";
const DONE = new RegExp(`\\b(?:i|we|i've|we've|your advisor)\\b[^.]{0,40}\\b${DID}\\b|\\b(?:has|have|is|are) (?:now |already |been |now been |already been )*${DID}\\b`, "i");
const AVAILABILITY = /\b(booked|reserved|under offer|no longer available|off the market|sold|exclusive(?:ly)?|last remaining|selling fast|available|on the market)\b/i;

type Metric = "yield" | "price" | "income" | "wault" | "size";
const METRIC: [Metric, RegExp][] = [
  ["yield", /\b(yield\w*|returns?)\b/i],
  ["income", /\b(income|rent\w*)\b/i],
  ["wault", /\b(wault|unexpired|lease (?:term|length))\b/i],
  ["price", /\b(price\w*|pricing|cost\w*|lot size|ticket)\b/i],
  ["size", /\b(size|floor ?space|area|footprint|building)\b/i],
];
const valueOf = (p: Property, m: Metric): number | null | undefined => (m === "yield" ? p.yield : m === "price" ? p.priceUsd : m === "income" ? p.netIncomeUsd : m === "wault" ? p.wault : p.size);

/** Why the text can't be shown, or null when every claim in it was confirmed. */
export function ungrounded(raw: string, ev: Evidence): string | null {
  const text = fold(raw);
  if (DONE.test(text)) return "claims an action was completed";
  if (/\boff-market\b|\bconfidential|\bNDAs?\b|\bundisclosed\b|\blocked\b/i.test(text)) return "mentions off-market deals";
  if (/\brespectively\b/i.test(text)) return "attributes figures ambiguously";

  const { mentions, masked } = findMentions(text, ev);
  const parts: { start: number; end: number }[] = [];
  let at = 0;
  for (const m of masked.matchAll(/\n+|[.!?;](?=\s|$)/g)) {
    parts.push({ start: at, end: m.index + m[0].length });
    at = m.index + m[0].length;
  }
  if (at < masked.length) parts.push({ start: at, end: masked.length });

  let carried: Property[] = [];
  for (const { start, end } of parts) {
    const s = masked.slice(start, end);
    const groups = groupsOf(mentions.filter((m) => m.start >= start && m.end <= end), masked).map((g) => ({ ...g, start: g.start - start, end: g.end - start }));
    const before = carried;
    const about = (pos: number): Subject => {
      const after = groups.find((g) => g.start >= pos);
      // "6.80% for Rhine Gateway": the name right after the claim.
      if (after && /^[^,;]{0,30}\b(?:for|at|from|of|on|is|belongs to|goes to)\s+(?:the\s+)?$/i.test(s.slice(pos, after.start).replace(/^\S+/, ""))) return { deals: after.deals, every: false, known: true };
      const pick = groups.filter((g) => g.end <= pos).at(-1) ?? after;
      if (pick) return { deals: pick.deals, every: false, known: true };
      if (/\b(both|all|each|every|these|they)\b/i.test(s.slice(0, pos + 1))) return { deals: ev.deals, every: true, known: true };
      if (before.length) return { deals: before, every: false, known: true };
      return { deals: ev.deals, every: false, known: ev.deals.length === 1 };
    };
    const why = checkPart(s, about, groups, ev);
    if (why) return why;
    if (groups.length) carried = groups.at(-1)!.deals;
  }
  return null;
}

/** Names next to each other ("Coslada and Rhine Gateway") count as one subject. */
function groupsOf(mentions: Mention[], text: string): Group[] {
  const out: Group[] = [];
  for (const m of mentions) {
    const last = out.at(-1);
    if (last && /^\s*(?:,\s*)?(?:and|&|or|,)\s*(?:the\s+)?$/i.test(text.slice(last.end, m.start))) {
      last.deals.push(m.deal);
      last.end = m.end;
    } else out.push({ deals: [m.deal], start: m.start, end: m.end });
  }
  return out;
}

/** Where the deals are named. Names are blanked out (same length), so "10 Throgmorton Avenue" isn't read as a figure. */
function findMentions(text: string, ev: Evidence) {
  const known = [...new Map([...ev.deals, ...ev.all].map((p) => [p.id, p])).values()];
  const forms = new Map<string, Property | null>();
  // A short form shared by two deals names neither.
  const add = (form: string, p: Property) => forms.set(form, forms.has(form) && forms.get(form) !== p ? null : p);
  for (const p of known) {
    const words = fold(p.name).split(/\s+/);
    for (let n = words.length; n >= 2; n--) add(words.slice(0, n).join(" "), p);
    if (words[0].length >= 5 && /^[A-Z]/.test(words[0])) add(words[0], p);
  }
  let masked = text;
  const mentions: Mention[] = [];
  for (const [form, deal] of [...forms].sort((a, b) => b[0].length - a[0].length)) {
    if (!deal) continue;
    masked = masked.replace(new RegExp(`(?<![\\w-])${esc(form)}(?![\\w-])`, "g"), (hit: string, pos: number) => {
      mentions.push({ deal, start: pos, end: pos + hit.length });
      return "_".repeat(hit.length);
    });
  }
  return { mentions: mentions.sort((a, b) => a.start - b.start), masked };
}

type Limits = ReturnType<typeof limitsOf>;

function checkPart(part: string, about: (pos: number) => Subject, groups: Group[], ev: Evidence): string | null {
  const limits = limitsOf(ev);
  // "above 6%", "your €50m–€200m range": a limit being quoted, not a fact about a deal.
  const asLimit = (pos: number) => /\b(above|over|under|below|at least|minimum|maximum|up to|within|criteri\w+|target|threshold|mandate|range|limit)\b/i.test(part.slice(Math.max(0, pos - 40), pos + 40));
  const one = (pos: number, test: (p: Property) => boolean) => {
    const { deals, every } = about(pos);
    return every ? deals.every(test) : deals.some(test);
  };
  const each = (pos: number, test: (p: Property) => boolean) => {
    const { deals, known } = about(pos);
    return known ? deals.every(test) : deals.some(test);
  };
  return (
    checkFigures(part, one, asLimit, limits, ev) ??
    checkTenure(part, each, ev) ??
    checkPlaces(part, each, asLimit, limits, ev) ??
    checkNames(part, limits, ev) ??
    checkMissing(part, each) ??
    checkQualities(part, each) ??
    checkRanking(part, about, groups, ev) ??
    checkMandate(part, about, ev)
  );
}

type Test = (pos: number, test: (p: Property) => boolean) => boolean;

function checkFigures(part: string, holds: Test, asLimit: (pos: number) => boolean, limits: Limits, ev: Evidence): string | null {
  let s = part;
  let why: string | null = null;
  // Words just before or after a figure, within the same clause.
  const near = (pos: number, len: number, re: RegExp) =>
    re.test(part.slice(Math.max(0, pos - 24), pos).split(/[,;:]/).at(-1)!) || re.test(part.slice(pos + len, pos + len + 24).split(/[,;:]| and /)[0]);
  /** Checks every match, then blanks it so the next rule doesn't read the same digits. */
  const every = (re: RegExp, label: string, ok: (hit: string, pos: number, num: string) => boolean) => {
    for (const m of [...s.matchAll(re)]) {
      if (!ok(m[0], m.index, m[1] ?? "")) why ??= `${label}: "${m[0].trim()}"`;
      s = s.slice(0, m.index) + " ".repeat(m[0].length) + s.slice(m.index + m[0].length);
    }
  };
  const inText = (p: Property, v: string, tail: string) => new RegExp(`(?<![\\d.])${esc(v)}${tail}`, "i").test(textOf(p));

  every(/(?:[€£$¥]|\b(?:AED|SAR|SGD|HKD|AUD|USD|EUR|GBP|JPY|INR|IDR|ZAR|KES|NGN|BRL|CAD|MXN)\s?)\s?\d[\d,]*(?:\.\d+)?\s?(?:million|billion|bn|mn|m|k)?\b|\b\d[\d,]*(?:\.\d+)?\s?(?:million|billion|bn|mn|m)\b(?!\s?(?:clear|high|long|wide|deep|from))/gi, "amount not in the data", (hit, pos) => {
    const v = squash(hit);
    if (asLimit(pos) && limits.money.has(v)) return true;
    const income = near(pos, hit.length, /\b(income|rent\w*|noi)\b/i);
    const price = near(pos, hit.length, /\b(price\w*|asking|guid\w+|cost\w*)\b/i);
    return holds(pos, (p) => {
      if (income && !price) return v === squash(formatIncome(p));
      if (price && !income) return v === squash(formatPrice(p));
      return v === squash(formatPrice(p)) || v === squash(formatIncome(p)) || squash(textOf(p)).includes(v);
    });
  });
  every(/(\d+(?:\.\d+)?)\s?(?:%|per ?cent\b)/gi, "percentage not in the data", (hit, pos, num) => {
    const v = Number(num);
    const isYield = (p: Property) => p.yield != null && Math.abs(p.yield - v) < 0.005;
    if (asLimit(pos) && limits.percent.has(v)) return true;
    if (near(pos, hit.length, /\byield\w*\b/i)) return holds(pos, isYield);
    return holds(pos, (p) => isYield(p) || p.occupancy === v || inText(p, num, "\\s?%"));
  });
  every(/(\d[\d,]*)\s?(?:sq\.? ?(?:m|ft)|sqm|sqft|square (?:met\w+|feet))\b/gi, "size not in the data", (hit, pos, num) => {
    const v = `${num.replace(/,/g, "")}sq${/f/i.test(hit.slice(num.length)) ? "ft" : "m"}`;
    return holds(pos, (p) => squash(formatSize(p) ?? "") === v || squash(textOf(p)).includes(v));
  });
  every(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ](?:years?|yrs?)\b/gi, "lease term not in the data", (hit, pos, num) => {
    const v = WORD_NUM[num.toLowerCase()] ?? Number(num);
    if (near(pos, hit.length, /\b(wault|unexpired)\b/i)) return holds(pos, (p) => p.wault === v);
    return holds(pos, (p) => p.wault === v || p.leaseYearsRemaining === v || inText(p, String(v), "[- ]years?"));
  });
  // Any other figure must appear in the deal's own text, or be the count the app stated.
  every(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)(?![\d%])/g, "figure not in the data", (hit, pos) => {
    const v = Number(hit.replace(/,/g, ""));
    if (v === ev.total || v === ev.deals.length) return true;
    return holds(pos, (p) => p.yearBuilt === v || inText(p, hit, "(?![\\d%])"));
  });
  return why;
}

function checkTenure(part: string, holds: Test, ev: Evidence): string | null {
  for (const m of part.matchAll(/\b(freehold|leasehold)\b/gi)) {
    const tail = part.slice(m.index + m[0].length, m.index + m[0].length + 22).trim();
    if (ev.mandate?.freeholdOnly && /^-?\s?(only|criteri|requirement|preference|mandate)/i.test(tail)) continue;
    const no = /\b(not|non|isn't|aren't|rather than|unlike|no)\b[^,]*$/i.test(part.slice(Math.max(0, m.index - 18), m.index));
    if (!holds(m.index, (p) => (p.tenure === m[1].toLowerCase()) !== no)) return `tenure not in the data: "${m[0]}"`;
  }
  return null;
}

/** A city, country or region named for a deal has to be that deal's. */
function checkPlaces(part: string, holds: Test, asLimit: (pos: number) => boolean, limits: Limits, ev: Evidence): string | null {
  for (const place of new Set([...ev.all, ...ev.deals].flatMap((p) => [p.city, p.country, regionLabel(p.region)]))) {
    const at = part.search(new RegExp(`(?<![\\w-])${esc(fold(place))}(?![\\w-])`));
    if (at < 0 || (limits.places.has(place) && asLimit(at))) continue;
    if (!holds(at, (p) => p.city === place || p.country === place || regionLabel(p.region) === place || textOf(p).includes(fold(place)))) return `location not in the data: "${place}"`;
  }
  return null;
}

/** Capitalised words must come from the deals' own data: an invented property, tenant or town doesn't. */
function checkNames(part: string, limits: Limits, ev: Evidence): string | null {
  const known = new Set([...ev.deals.flatMap((p) => wordsOf(`${textOf(p)} ${regionLabel(p.region)} ${assetClassLabel(p.assetClass)} ${assetClassLabel(p.assetClass, true)}`)), ...[...limits.places].flatMap(wordsOf)]);
  const lead = part.match(/^[\s\-•"'(]*/)![0].length;
  for (const m of part.matchAll(/\p{Lu}[\p{L}\d'&]*(?:[ -]\p{Lu}[\p{L}\d'&]*)*/gu)) {
    const words = m[0].replace(/'s\b/g, "").split(/[ \-&']+/).filter(Boolean);
    for (const [i, w] of words.entries()) {
      const k = w.toLowerCase();
      if (known.has(k) || GENERIC.has(k) || w.length === 1) continue;
      if (m.index === lead && i === 0) {
        if (STARTERS.has(k)) continue;
        // An ordinary word opening a sentence, unless it is used as a name.
        if (words.length === 1 && !/^\s*(,|(yields?|is|has|offers?|leads?|stands|comes|sits|provides|delivers|costs?|at|in)\b)/i.test(part.slice(m.index + m[0].length))) continue;
      }
      return `name not in the data: "${m[0]}"`;
    }
  }
  return null;
}

/** "WAULT is not stated" is a claim too: the figure really has to be missing. */
function checkMissing(part: string, holds: Test): string | null {
  const TENANT = /\b(tenants?|occupiers?)\b/i;
  for (const m of part.matchAll(/\b(?:not|isn't|aren't|no|without(?: an?)?|un)[ -]?(?:been |yet |currently |publicly )*(?:stated|disclosed|published|provided|given|specified|reported)\b|\bunknown\b|\bon application\b/gi)) {
    // The figure named nearest to the words, in the same clause.
    const start = Math.max(...[",", ";", ":"].map((c) => part.lastIndexOf(c, m.index))) + 1;
    const end = part.slice(m.index).search(/[,;:]/);
    const clause = part.slice(start, end < 0 ? undefined : m.index + end);
    const at = m.index - start;
    const near = [...METRIC, ["tenant", TENANT] as const]
      .flatMap(([k, re]) => [...clause.matchAll(new RegExp(re.source, "gi"))].map((x) => [k, x.index > at ? x.index - at - m[0].length : at - x.index - x[0].length] as const))
      .sort((a, b) => a[1] - b[1])[0]?.[0];
    if (!near || !holds(m.index, (p) => (near === "tenant" ? !p.tenants : valueOf(p, near) == null))) return `"${m[0]}" can't be confirmed`;
  }
  return null;
}

function checkQualities(part: string, holds: Test): string | null {
  for (const m of part.matchAll(QUALITIES)) {
    const term = m[0].toLowerCase().replace(/-/g, " ");
    const stem = /^(vacan|refurbish|reversion|index)/.exec(term)?.[0] ?? term;
    const published = (p: Property) => {
      const t = textOf(p).toLowerCase().replace(/-/g, " ");
      return (/^fully/.test(term) && p.occupancy === 100) || t.includes(stem) || (/^under ?rented/.test(term) && /under ?rented/.test(t));
    };
    if (!holds(m.index, published)) return `quality not in the data: "${m[0]}"`;
  }
  const status = AVAILABILITY.exec(part);
  const isSo = (p: Property) => (/^sold$/i.test(status![0]) ? p.priceType === "sold" : /^under offer$/i.test(status![0]) ? p.status === "under-offer" : /^(available|on the market)$/i.test(status![0]) && p.status === "active" && p.priceType !== "sold");
  if (status && !holds(status.index, isSo)) return `availability claim: "${status[0]}"`;
  return null;
}

/** Investment limits the text may quote back: the mandate's and the search's. */
function limitsOf(ev: Evidence) {
  const money = new Set<string>();
  const percent = new Set<number>();
  const places = new Set<string>();
  const add = (v: number | undefined, ccy: Property["currency"]) => v != null && money.add(squash(formatMoney(v * 1e6, ccy)));
  if (ev.mandate) {
    add(ev.mandate.dealSizeMin, ev.mandate.currency);
    add(ev.mandate.dealSizeMax, ev.mandate.currency);
    if (ev.mandate.minYield != null) percent.add(ev.mandate.minYield);
    ev.mandate.regions.forEach((r) => places.add(regionLabel(r)));
  }
  if (ev.filters) {
    for (const v of [ev.filters.minPrice, ev.filters.maxPrice, ev.filters.minIncome]) add(v, ev.filters.ccy);
    for (const v of [ev.filters.minYield, ev.filters.maxYield]) if (v != null) percent.add(v);
    ev.filters.regions.forEach((r) => places.add(regionLabel(r)));
    ev.filters.countries.forEach((c) => places.add(c));
  }
  return { money, percent, places };
}

const SUPERLATIVE = /\b(highest|lowest|longest|shortest|largest|biggest|smallest|cheapest|strongest|best|greatest|most (?:expensive|income|affordable)|least expensive|leads?|leading|tops|stands? out|standout|outperforms?|the only|the top|number one)\b/gi;
const COMPARATIVE = /\b(higher|lower|longer|shorter|larger|bigger|smaller|cheaper|stronger|weaker|better|worse|greater|more (?:expensive|income|affordable)|less expensive)\b/gi;

/** What a ranking word is about ("highest … yield") and which end of the scale; null when unclear. */
function metricFor(word: string, part: string, pos: number): { metric: Metric; max: boolean } | null {
  const w = word.toLowerCase();
  if (/cheap|affordable|(least|less) expensive/.test(w)) return { metric: "price", max: false };
  if (/expensive/.test(w)) return { metric: "price", max: true };
  if (/income/.test(w)) return { metric: "income", max: true };
  const after = part.slice(pos + word.length, pos + word.length + 32).split(/[,;]| and | but | than /)[0];
  const found = METRIC.map(([m, re]) => [m, after.search(re)] as const)
    .filter(([, i]) => i >= 0)
    .sort((a, b) => a[1] - b[1])[0]?.[0];
  const metric = found ?? METRIC.find(([, re]) => re.test(part.slice(Math.max(0, pos - 28), pos)))?.[0] ?? (/larg|big|small/.test(w) ? "size" : undefined);
  if (!metric) return null;
  // "Best price" could mean either end; "best yield" can't.
  if (metric === "price" && /best|strong|better|lead|stand|top|outperform/.test(w)) return null;
  return { metric, max: !/lowest|shortest|smallest|lower|shorter|smaller|weaker|worse/.test(w) };
}

function checkRanking(part: string, about: (pos: number) => Subject, groups: Group[], ev: Evidence): string | null {
  const pool = [...new Map([...ev.all, ...ev.deals].map((p) => [p.id, p])).values()];
  for (const m of part.matchAll(SUPERLATIVE)) {
    const found = metricFor(m[0], part, m.index);
    const { deals, known } = about(m.index);
    if (!found || /only/i.test(m[0]) || !known || deals.length !== 1) return `ranking can't be confirmed: "${m[0]}"`;
    const values = pool.map((p) => valueOf(p, found.metric)).filter((v): v is number => v != null);
    const v = valueOf(deals[0], found.metric);
    if (v == null || v !== (found.max ? Math.max(...values) : Math.min(...values))) return `ranking is wrong: "${m[0]}"`;
  }
  for (const m of part.matchAll(COMPARATIVE)) {
    const found = metricFor(m[0], part, m.index);
    const { deals, known } = about(m.index);
    const named = groups.find((g) => g.start > m.index && /\bthan\b/i.test(part.slice(m.index, g.start)))?.deals;
    const others = named ?? (ev.deals.length === 2 && deals.length === 1 ? ev.deals.filter((p) => p !== deals[0]) : []);
    if (!found || !known || deals.length !== 1 || !others.length) return `comparison can't be confirmed: "${m[0]}"`;
    const v = valueOf(deals[0], found.metric);
    const beats = (p: Property) => {
      const o = valueOf(p, found.metric);
      return v != null && o != null && (found.max ? v > o : v < o);
    };
    if (!others.every(beats)) return `comparison is wrong: "${m[0]}"`;
  }
  return null;
}

/** "Meets your mandate", "misses your yield target": checked with the portal's own mandate rules. */
function checkMandate(part: string, about: (pos: number) => Subject, ev: Evidence): string | null {
  const m = /\b(mandate|criteri\w+|your (?:target|requirement|range|deal size|minimum))\b/i.exec(part);
  if (!m) return null;
  if (!ev.mandate) return "mentions a mandate the investor hasn't set";
  const mandate = ev.mandate;
  const CRITERIA = [["region", /\bregion\b/i], ["assetClass", /\basset class\b|\bsector\b/i], ["size", /\bsize\b|\bprice\b|\brange\b/i], ["yield", /\byield\b/i], ["tenure", /\btenure\b|\bfreehold\b/i]] as const;
  const named = CRITERIA.filter(([, re]) => re.test(part)).map(([k]) => k);
  const negative = /\b(not|miss\w*|below|outside|falls? short|fails?|except|without|exceeds?|but)\b|n't\b/i.test(part);
  const { deals, known } = about(m.index);
  if (!known) return "mandate claim without a deal";
  const ok = (p: Property) => {
    const fit = mandateFit(p, mandate);
    if (negative) return named.length ? named.some((k) => !fit[k]) : Object.values(fit).some((v) => !v);
    return named.length && !/\b(every|all|full\w*)\b/i.test(part) ? named.every((k) => fit[k]) : Object.values(fit).every(Boolean);
  };
  return deals.every(ok) ? null : "mandate claim is wrong";
}
