import { relativeChange, wordsToDigits } from "./numbers";
import { leaveOut, reconcile } from "./operations";
import { coherentPlaces, countriesIn, countryName, NO_PLACES, withoutCountries, type Places } from "./places";
import type { Access, FilterDefaults, Filters, SortId } from "@/lib/filters";
import { REGIONS, type AssetClassId, type RegionId } from "@/lib/taxonomy";
import type { Currency } from "@/lib/types";
import type { Action, Intent } from "./intent";

// The built-in parser: plain keyword rules, no AI. It runs when no API key is
// set or the AI service fails, so the demo never depends on a single API call.
// It covers the brief's example questions: region, asset class, yield above or
// below X, price below / above / between, freehold, "top N by yield", compare.

const REGION_WORDS: [RegionId, RegExp][] = [
  ["uk", /\b(uk|u\.k\.|united kingdom|britain|british|england|scotland|wales)\b/],
  ["europe", /\b(europe|european|eu|continental|germany|france|spain|netherlands|poland|italy|portugal|ireland)\b/],
  ["middle-east", /\b(middle[\s-]*east(ern)?|mid[\s-]*east|m\.e\.|mena|gulf|gcc|uae|u\.a\.e\.?|emirates|dubai|abu dhabi|saudi|ksa|riyadh|jeddah|qatar|doha|bahrain|kuwait|oman|muscat)(?![a-z])/],
  ["asia", /\b(asia|asian|asia[\s-]*pac(ific)?|apac|far east|singapore|japan|tokyo|hong kong|china|india|vietnam|indonesia)\b/],
  ["australia", /\b(australia|australian|aus|aussie|oz|anz|sydney|melbourne|brisbane|perth)\b/],
  ["usa", /\b(usa|u\.s\.a?\.?|united states|the states|america|american|north america|new york)\b/],
  ["africa", /\b(africa|african|kenya|nairobi|nigeria|lagos|johannesburg)\b/],
  ["rest-of-world", /\b(rest of (the )?world|latin america|brazil|canada|mexico)\b/],
];

const ASSET_WORDS: [AssetClassId, RegExp][] = [
  ["industrial", /\b(logistics?|industrial|warehouses?|distribution|data ?cent(re|er)s?|sheds?)\b/],
  ["retail", /\b(retail|malls?|shopping|retail parks?|shops?)\b/],
  ["offices", /\b(offices?)\b/],
  ["hotels", /\b(hotels?|hospitality|resorts?)\b/],
  ["mixed-use", /\b(mixed[- ]use)\b/],
  ["other", /\b(care homes?|healthcare|education|student|schools?|specialist)\b/],
];

const CURRENCY_WORDS: [Currency, RegExp][] = [
  ["EUR", /€|\beur(os?)?\b/],
  ["GBP", /£|\bgbp\b|\bpounds?\b|\bsterling\b/],
  ["AED", /\baed\b|\bdirhams?\b/],
  ["SAR", /\bsar\b|\briyals?\b/],
  ["SGD", /\bsgd\b|\bs\$/],
  ["HKD", /\bhkd\b|\bhk\$/],
  ["AUD", /\baud\b|\ba\$/],
  ["JPY", /\bjpy\b|¥|\byen\b/],
  ["USD", /\$|\busd\b|\bdollars?\b/],
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

const found = <T,>(text: string, table: [T, RegExp][]) => table.filter(([, re]) => re.test(text)).map(([id]) => id);

/** Regions named in free text ("middleeast", "mid east", "asia pac"). Also used to check the AI's answer. */
export const regionsIn = (text: string) => found(text.toLowerCase(), REGION_WORDS);

/** The currencies named in the message. */
export const currenciesIn = (text: string): Currency[] => found(normalise(text), CURRENCY_WORDS);

const COUNT = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)";
const toCount = (w: string) => NUMBER_WORDS[w] ?? Number(w);

/**
 * How many deals the person asked for, read from their own words so the AI
 * can't drop it: "compare 2", "the top three", "5 offices", "I said 2", "just two".
 * A number that is a yield, price or size ("6%", "€50m", "2 bn") never counts.
 */
export function requestedCount(message: string): number | undefined {
  const t = ` ${wordsToDigits(message.toLowerCase().replace(/\s+/g, " ").trim())} `;
  const notAmount = "(?!\\s*(?:%|percent|m\\b|mn\\b|bn\\b|b\\b|k\\b|million|billion|thousand|sq|yrs?|years?|\\.\\d|,\\d))";
  const patterns = [
    `\\bcompare (?:the |my |only |just )?(?:top |best |first )?${COUNT}${notAmount}\\b`,
    `\\b(?:top|first|best)\\s+${COUNT}${notAmount}\\b`,
    `\\b(?:i said|i asked for|i wanted|i want|i meant|make it|only|just)\\s+(?:the )?${COUNT}${notAmount}\\b`,
    `\\b${COUNT}\\s+(?:highest|cheapest|best|largest|biggest|most|top|newest|properties|property|assets|deals|opportunities|ones|investments|hotels|offices|options|of them|of these)\\b`,
    `^ (?:no[,.!]? )?${COUNT}${notAmount}[ .!]*$`,
  ];
  for (const p of patterns) {
    const m = t.match(new RegExp(p));
    if (m) {
      const n = toCount(m[1]);
      if (n >= 1 && n <= 50) return n;
    }
  }
  return undefined;
}

/**
 * "I said 2", "no, only two", "just 3 please", "2": a correction of the last
 * answer's number, with nothing else asked. Repeats the last answer with it.
 */
export function isCountCorrection(message: string) {
  const t = message.toLowerCase().replace(/\s+/g, " ").trim();
  return (
    requestedCount(t) != null &&
    /^(no[,.!]?\s*|sorry[,.!]?\s*)?(i said|i asked for|i wanted|i meant|make it|only|just|i want)?\s*(the )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)( (of them|of these|properties|deals|ones|please|not \w+))?[\s.!]*(please)?[\s.!]*$/.test(t)
  );
}

/** "€50m", "AED 500 million", "1.2bn" → amounts in millions, with where they appear. */
function amounts(text: string) {
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(bn|billion|b|m|mn|million|k|thousand)\b/g;
  const out: { value: number; at: number }[] = [];
  for (const m of text.matchAll(re)) {
    const n = Number(m[1].replace(/,/g, ""));
    const unit = m[2];
    const millions = /^(bn|billion|b)$/.test(unit) ? n * 1000 : /^(k|thousand)$/.test(unit) ? n / 1000 : n;
    out.push({ value: millions, at: m.index ?? 0 });
  }
  return out;
}

const before = (text: string, at: number) => text.slice(Math.max(0, at - 22), at);

/**
 * `places`: the cities and countries this user can see listings in. A named city becomes a
 * text search for it (so "offices in Manchester" finds Manchester, not the whole UK).
 */
export function parseMessage(message: string, prev: Filters, d: FilterDefaults, places: Places = NO_PLACES): Intent {
  const t = normalise(message);
  // Whole-word match on letters and digits only ("st. albans" ≈ "st albans").
  const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const city = [...places.cities.values()].find((c) => words(t).includes(words(c.name)))?.name;

  let action: Action = "search";
  if (/\bcompare\b/.test(t)) action = "compare";
  else if (/^(why|how come|explain|what makes|tell me (more )?about|which (one|of these))/.test(t)) action = "answer";

  // Regions named to be left out ("not in Europe", "outside the UK") or widened
  // beyond ("not just Europe", "anywhere"): never read as a region to search.
  const geo = geography(t);
  const regions = geo.named.filter((r) => !geo.excluded.includes(r) && !geo.widened.includes(r));
  const assets = found(t, ASSET_WORDS);
  const { wanted: countries, excluded: leftOut } = countriesIn(t);
  // "Raise my budget by 20%": worked out from the current search.
  const relative = relativeChange(t, prev);
  // A follow-up ("now only freehold", "and above 7%") refines the current view;
  // a new request with its own region or asset class starts fresh.
  const followUp =
    action === "answer" ||
    /^(now|only|just|also|and|but|then|what about|how about|show only|same|of these|those)\b/.test(t) ||
    !!relative ||
    (regions.length === 0 && assets.length === 0 && countries.length === 0);
  // A new search keeps the currency the investor was working in.
  const f: Filters = followUp
    ? { ...prev }
    : { regions: [], countries: [], assets: [], q: "", ccy: prev.ccy, sort: d.sort };
  const prior = { ...f };
  const set: Partial<Filters> = {};

  if (regions.length) {
    f.regions = set.regions = regions;
    f.countries = [];
  }
  if (city) {
    f.q = set.q = city;
    if (!regions.length) f.regions = [];
  }
  if (assets.length) f.assets = assets;
  // Data centres are a type within Industrial & Logistics: search for them by name too.
  if (/\bdata[\s-]*cent(er|re)s?\b/.test(t) && !city) f.q = "data centre";
  if (countries.length) f.countries = set.countries = countries;

  // Yield: "above 6.5%", "yielding over 7%", "6%+", "under 5%"
  const minYield =
    t.match(/(?:above|over|more than|greater than|at least|minimum|min\.?|>=?|from)\s*(\d+(?:\.\d+)?)\s*%/) ??
    t.match(/(\d+(?:\.\d+)?)\s*%\s*(?:\+|plus|or (?:more|above|higher))/);
  const maxYield = t.match(/(?:below|under|less than|up to|at most|no more than|maximum|max\.?|<=?)\s*(\d+(?:\.\d+)?)\s*%/);
  if (minYield) f.minYield = set.minYield = Number(minYield[1]);
  if (maxYield) f.maxYield = set.maxYield = Number(maxYield[1]);

  // Price: currency first, then bounds by the word before each amount.
  const currency = found(t, CURRENCY_WORDS)[0];
  const money = amounts(t);
  if (relative?.value != null) f[relative.key] = set[relative.key] = relative.value;
  else if (money.length && !relative) {
    if (currency) f.ccy = set.ccy = currency;
    const between = /between\s|\d (?:million|billion|bn|mn|m) to \S?\d/.test(t);
    if (between && money.length >= 2) {
      f.minPrice = set.minPrice = Math.min(money[0].value, money[1].value);
      f.maxPrice = set.maxPrice = Math.max(money[0].value, money[1].value);
    } else {
      for (const m of money) {
        const ctx = before(t, m.at);
        if (/(under|below|less than|up to|at most|max(imum)?|no more than|<|cheaper than|within)\s*\S*\s*$/.test(ctx)) f.maxPrice = set.maxPrice = m.value;
        else if (/(over|above|more than|at least|min(imum)?|from|>|larger than)\s*\S*\s*$/.test(ctx)) f.minPrice = set.minPrice = m.value;
      }
    }
  }

  if (/\b(excluding|exclude|no|not|without) leasehold\b|\bfreehold\b/.test(t)) f.tenure = "freehold";
  else if (/\bleasehold\b/.test(t)) f.tenure = "leasehold";

  // Confidential deals: which side of the NDA the message asks for.
  let access: Access | undefined;
  if (/\b(ndas?|off[\s-]?market|confidential|locked|unlocked)\b/.test(t)) {
    if (/\b(no|without( an?)?|not|don'?t (need|have|require)( an?)?|doesn'?t (need|have|require)( an?)?|excluding|exclude) (ndas?|off[\s-]?market|confidential|locked)\b/.test(t)) access = "open";
    else if (/\b(signed|unlocked)\b/.test(t) && !/\b(not|haven'?t|yet to|unsigned)\b/.test(t)) access = "signed";
    else access = "nda";
    f.access = access;
  }

  let sort: SortId | undefined;
  if (/highest[- ]yield|(best|better|higher)[- ]yield|yields? (better|higher|more)|top yield|by yield|highest[- ]yielding|highest returns?/.test(t)) sort = "yield-desc";
  else if (/cheapest|lowest price|least expensive|smallest/.test(t)) sort = "price-asc";
  else if (/most expensive|largest|biggest|highest price/.test(t)) sort = "price-desc";
  else if (/highest income|most income/.test(t)) sort = "income-desc";
  else if (/newest|latest|most recent/.test(t)) sort = "newest";
  if (sort) f.sort = sort;

  // Geography: leave out excluded regions, or drop the restriction.
  if (geo.anywhere) { f.regions = []; f.countries = []; }
  if (geo.excluded.length) {
    f.regions = leaveOut(f, geo.excluded);
  }
  if (f.regions.length === REGIONS.length) f.regions = [];
  if (leftOut.length) f.countries = withoutCountries(f, leftOut, places);
  coherentPlaces(f, set, places);
  // Inherit or convert the currency; drop a kept bound the new one contradicts.
  const adjustments = reconcile(prior, f, set);
  if (relative && relative.value == null) adjustments.push(NO_BOUND[relative.key]);

  const top = requestedCount(t);
  if (top) f.limit = top;
  else if (!followUp) f.limit = undefined;

  // Nothing recognised at all: treat the message as a keyword search (a name, city or tenant).
  const recognised =
    city || regions.length || assets.length || countries.length || minYield || maxYield || money.length || sort || top ||
    geo.anywhere || geo.excluded.length || leftOut.length || relative || access ||
    /freehold|leasehold/.test(t);
  const keywordOnly = action === "search" && !recognised;
  if (keywordOnly) {
    f.q = t.replace(/^(show|find|search|look for|any|do you have)( me)?\s*/, "").replace(/[?.!]+$/, "").slice(0, 60);
    f.regions = [];
    f.assets = [];
    f.countries = [];
  } else if (!followUp && !city && f.q !== "data centre") {
    f.q = "";
  }

  return { action, filters: f, keywordOnly, adjustments };
}

/** Said when "raise my budget" has nothing to raise. Completes "I …". */
export const NO_BOUND = {
  maxPrice: "couldn't change the budget, because this search has no maximum price",
  minPrice: "couldn't change the minimum price, because this search has none",
  minYield: "couldn't change the yield, because this search has no minimum yield",
  maxYield: "couldn't change the maximum yield, because this search has none",
} as const;

/** Lower case, single spaces, and common misspellings of money and yield words. */
export function normalise(message: string) {
  return (
    wordsToDigits(
      message
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\bmil+i?o+n?s?\b|\bmil+on?s?\b|\bmio\b/g, "million")
      .replace(/\bbil+i?o+n?s?\b/g, "billion")
      .replace(/\bdol+[aoe]r?s?\b|\bdol+a?ers?\b/g, "dollars")
      .replace(/\beur?o?s\b/g, "euros")
      .replace(/\s*(per ?cent|pct|percent)\b/g, "%"),
    )
      // "yield less than 6" / "yielding at least 7": a yield is a percentage.
      .replace(/(\byield\w*\b[^\d%]{0,25}?)(\d+(?:\.\d+)?)(?![\d.]*\s*(?:%|m\b|mn\b|bn\b|b\b|k\b|million|billion|thousand|sq|years?))/g, "$1$2%")
  );
}

/** Regions the message leaves out or widens beyond, and whether it drops the geography. */
export function geography(t: string) {
  const excluded: RegionId[] = [];
  const widened: RegionId[] = [];
  // In the order they appear, so "outside Europe and the UK" excludes both.
  // A country left out ("not in Germany") doesn't leave out its whole region.
  const hits = REGION_WORDS.flatMap(([id, re]) => {
    const m = [...t.matchAll(new RegExp(re, "g"))].find((x) => id === "uk" || id === "usa" || !countryName(x[0]) || !countriesIn(t).excluded.includes(countryName(x[0])!));
    return m ? [{ id, at: m.index, end: m.index + m[0].length }] : [];
  }).sort((x, y) => x.at - y.at);
  let prev: { kind: "excluded" | "widened" | null; end: number } = { kind: null, end: 0 };
  for (const h of hits) {
    const lead = t.slice(Math.max(0, h.at - 30), h.at);
    const listed = prev.kind && /^\s*(,|and|or|nor)\s+(the\s+|in\s+)*$/.test(t.slice(prev.end, h.at));
    let kind: "excluded" | "widened" | null = null;
    if (listed) kind = prev.kind;
    else if (/\b(not|need not be|needn'?t be|doesn'?t have to be|does not have to be)\s+(just|only|necessarily)\s+(in\s+|the\s+)*$|\bbeyond\s+(the\s+)?$|\bas well as\s+(the\s+)?$/.test(lead)) kind = "widened";
    else if (/\b(not|outside|excluding|exclude|except|other than|apart from|anywhere but|but not|no)\s+(of\s+|in\s+|the\s+)*$/.test(lead)) kind = "excluded";
    if (kind === "excluded") excluded.push(h.id);
    if (kind === "widened") widened.push(h.id);
    prev = { kind, end: h.end };
  }
  const anywhere = widened.length > 0 || /\b(anywhere|globally|global|worldwide|world ?wide|all regions|any region|everywhere|any ?where in the world)\b/.test(t) && !/\banywhere but\b/.test(t);
  return { named: REGION_WORDS.map(([id]) => id).filter((id) => hits.some((h) => h.id === id)), excluded, widened, anywhere };
}
