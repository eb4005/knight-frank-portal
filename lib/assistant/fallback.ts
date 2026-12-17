import type { FilterDefaults, Filters, SortId } from "@/lib/filters";
import type { AssetClassId, RegionId } from "@/lib/taxonomy";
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

/** Countries named in the data, with a few common short forms. */
const COUNTRY_ALIASES: Record<string, string> = {
  uae: "United Arab Emirates",
  "saudi arabia": "Saudi Arabia",
  germany: "Germany",
  france: "France",
  spain: "Spain",
  netherlands: "Netherlands",
  poland: "Poland",
  italy: "Italy",
  portugal: "Portugal",
  ireland: "Ireland",
  singapore: "Singapore",
  japan: "Japan",
  "hong kong": "Hong Kong",
  india: "India",
  vietnam: "Vietnam",
  indonesia: "Indonesia",
  kenya: "Kenya",
  nigeria: "Nigeria",
  "south africa": "South Africa",
  brazil: "Brazil",
  canada: "Canada",
  mexico: "Mexico",
};

const CURRENCY_WORDS: [Currency, RegExp][] = [
  ["EUR", /€|\beur(os?)?\b/],
  ["GBP", /£|\bgbp\b|\bpounds?\b/],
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

const COUNT = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)";
const toCount = (w: string) => NUMBER_WORDS[w] ?? Number(w);

/**
 * How many deals the person asked for, read from their own words so the AI
 * can't drop it: "compare 2", "the top three", "5 offices", "I said 2", "just two".
 * A number that is a yield, price or size ("6%", "€50m", "2 bn") never counts.
 */
export function requestedCount(message: string): number | undefined {
  const t = ` ${message.toLowerCase().replace(/\s+/g, " ").trim()} `;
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
 * `cities`: the cities this user can see listings in. A named city becomes a
 * text search for it (so "offices in Manchester" finds Manchester, not the whole UK).
 */
export function parseMessage(message: string, prev: Filters, d: FilterDefaults, cities: string[] = []): Intent {
  const t = message.toLowerCase().replace(/\s+/g, " ").trim();
  // Whole-word match on letters and digits only ("st. albans" ≈ "st albans").
  const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const city = cities.find((c) => words(t).includes(words(c)));

  let action: Action = "search";
  if (/\bcompare\b/.test(t)) action = "compare";
  else if (/^(why|how come|explain|what makes|tell me (more )?about|which (one|of these))/.test(t)) action = "answer";

  const regions = found(t, REGION_WORDS);
  const assets = found(t, ASSET_WORDS);
  // A follow-up ("now only freehold", "and above 7%") refines the current view;
  // a new request with its own region or asset class starts fresh.
  const followUp =
    action === "answer" ||
    /^(now|only|just|also|and|but|then|what about|how about|show only|same|of these|those)\b/.test(t) ||
    (regions.length === 0 && assets.length === 0);
  const f: Filters = followUp
    ? { ...prev }
    : { regions: [], countries: [], assets: [], q: "", ccy: d.ccy, sort: d.sort };

  if (regions.length) {
    f.regions = regions;
    f.countries = [];
  }
  if (city) {
    f.q = city;
    if (!regions.length) f.regions = [];
  }
  if (assets.length) f.assets = assets;
  // Data centres are a type within Industrial & Logistics: search for them by name too.
  if (/\bdata[\s-]*cent(er|re)s?\b/.test(t) && !city) f.q = "data centre";
  const countries = Object.entries(COUNTRY_ALIASES)
    .filter(([word]) => new RegExp(`\\b${word}\\b`).test(t))
    .map(([, name]) => name);
  if (countries.length) f.countries = [...new Set(countries)];

  // Yield: "above 6.5%", "yielding over 7%", "6%+", "under 5%"
  const minYield =
    t.match(/(?:above|over|more than|greater than|at least|minimum|min\.?|>=?|from)\s*(\d+(?:\.\d+)?)\s*%/) ??
    t.match(/(\d+(?:\.\d+)?)\s*%\s*(?:\+|plus|or (?:more|above|higher))/);
  const maxYield = t.match(/(?:below|under|less than|up to|maximum|max\.?|<=?)\s*(\d+(?:\.\d+)?)\s*%/);
  if (minYield) f.minYield = Number(minYield[1]);
  if (maxYield) f.maxYield = Number(maxYield[1]);

  // Price: currency first, then bounds by the word before each amount.
  const currency = found(t, CURRENCY_WORDS)[0];
  const money = amounts(t);
  if (money.length) {
    if (currency) f.ccy = currency;
    const between = t.match(/between\s/);
    if (between && money.length >= 2) {
      f.minPrice = Math.min(money[0].value, money[1].value);
      f.maxPrice = Math.max(money[0].value, money[1].value);
    } else {
      for (const m of money) {
        const ctx = before(t, m.at);
        if (/(under|below|less than|up to|max(imum)?|no more than|<|cheaper than|within)\s*\S*\s*$/.test(ctx)) f.maxPrice = m.value;
        else if (/(over|above|more than|at least|min(imum)?|from|>|larger than)\s*\S*\s*$/.test(ctx)) f.minPrice = m.value;
      }
    }
  }

  if (/\b(excluding|exclude|no|not|without) leasehold\b|\bfreehold\b/.test(t)) f.tenure = "freehold";
  else if (/\bleasehold\b/.test(t)) f.tenure = "leasehold";

  let sort: SortId | undefined;
  if (/highest[- ]yield|best[- ]yield|top yield|by yield|highest[- ]yielding|highest returns?/.test(t)) sort = "yield-desc";
  else if (/cheapest|lowest price|least expensive|smallest/.test(t)) sort = "price-asc";
  else if (/most expensive|largest|biggest|highest price/.test(t)) sort = "price-desc";
  else if (/highest income|most income/.test(t)) sort = "income-desc";
  else if (/newest|latest|most recent/.test(t)) sort = "newest";
  if (sort) f.sort = sort;

  const top = requestedCount(t);
  if (top) f.limit = top;
  else if (!followUp) f.limit = undefined;

  // Nothing recognised at all: treat the message as a keyword search (a name, city or tenant).
  const recognised =
    city || regions.length || assets.length || countries.length || minYield || maxYield || money.length || sort || top ||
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

  return { action, filters: f, keywordOnly };
}
