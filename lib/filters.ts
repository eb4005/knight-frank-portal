import fxData from "@/data/fx.json";
import {
  ASSET_CLASSES,
  REGIONS,
  assetClassLabel,
  regionLabel,
  type AssetClassId,
  type RegionId,
} from "./taxonomy";
import type { Currency, Property, Tenure } from "./types";

// Search and filtering for the portal. Plain functions with no UI, so the same
// logic serves the filter panel, the page address (URL) and, later, the AI
// assistant, which only has to produce a Filters object.

const FX = fxData.rates as Record<Currency, number>;
export const FILTER_CURRENCIES = Object.keys(FX) as Currency[];

/** Millions in a currency → US dollars, at the fixed demo rates. */
export const millionsToUsd = (millions: number, ccy: Currency) => millions * 1e6 * FX[ccy];

/**
 * What an investor may see of a confidential deal before signing an NDA. The
 * server builds this, so the name, city and exact figures never reach the browser.
 */
export type LockedTeaser = {
  id: string;
  region: RegionId;
  assetClass: AssetClassId;
  image: string;
  /** e.g. "€100m–€200m", or "On application" */
  priceGuide: string;
  /** The same band in US dollars, so price filters still work. null = price on application. */
  bandUsd: [number, number] | null;
  listedAt: string;
};

/** One card in the portal: either a full listing or a locked teaser. */
export type Listing =
  | { locked: false; property: Property; fits: boolean; match: number }
  | { locked: true; teaser: LockedTeaser; match: number };

export const listingId = (l: Listing) => (l.locked ? l.teaser.id : l.property.id);
const regionOf = (l: Listing) => (l.locked ? l.teaser.region : l.property.region);
const assetOf = (l: Listing) => (l.locked ? l.teaser.assetClass : l.property.assetClass);

export const SORTS = [
  { id: "match", label: "Best match" },
  { id: "newest", label: "Newest" },
  { id: "yield-desc", label: "Highest yield" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "income-desc", label: "Highest income" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];

/**
 * Confidential deals: "nda" = off-market deals that need an NDA (signed or not),
 * "signed" = those this user can already open, "open" = deals without an NDA.
 * Uses only what a locked card already shows: that the deal is off-market.
 */
export const ACCESS = [
  { id: "open", label: "No NDA needed" },
  { id: "nda", label: "Off-market (NDA)" },
  { id: "signed", label: "NDA signed" },
] as const;
export type Access = (typeof ACCESS)[number]["id"];

export type Filters = {
  regions: RegionId[];
  countries: string[];
  assets: AssetClassId[];
  /** Free-text search over name, city, country and type. */
  q: string;
  /** Currency the price and income filters are typed in. */
  ccy: Currency;
  /** Price and income bounds are in millions of `ccy`. */
  minPrice?: number;
  maxPrice?: number;
  minYield?: number;
  maxYield?: number;
  tenure?: Tenure;
  access?: Access;
  minIncome?: number;
  /** Square metres. */
  minSize?: number;
  sort: SortId;
  /** Show only the first N results ("the three highest-yielding…"). */
  limit?: number;
};

/** Per-user defaults: investors sort by mandate fit and filter in their mandate currency. */
export type FilterDefaults = { sort: SortId; ccy: Currency };

// --- Reading and writing the page address -----------------------------------
// The URL is the single source of truth: every filter lives in the query string,
// so views can be shared, bookmarked, and restored with the back button.

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function read(p: Params, key: string): string | undefined {
  if (p instanceof URLSearchParams) return p.get(key) ?? undefined;
  const v = p[key];
  return Array.isArray(v) ? v[0] : v;
}

const list = (s?: string) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);

function num(s?: string) {
  if (s == null || s.trim() === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function parseFilters(p: Params, d: FilterDefaults): Filters {
  const regionIds: readonly string[] = REGIONS.map((r) => r.id);
  const assetIds: readonly string[] = ASSET_CLASSES.map((a) => a.id);
  const sort = read(p, "sort");
  const ccy = read(p, "ccy");
  const tenure = read(p, "tenure");
  const access = read(p, "access");
  const limit = num(read(p, "limit"));
  return {
    regions: list(read(p, "region")).filter((r) => regionIds.includes(r)) as RegionId[],
    countries: list(read(p, "country")),
    assets: list(read(p, "asset")).filter((a) => assetIds.includes(a)) as AssetClassId[],
    q: read(p, "q")?.trim() ?? "",
    ccy: FILTER_CURRENCIES.includes(ccy as Currency) ? (ccy as Currency) : d.ccy,
    minPrice: num(read(p, "minPrice")),
    maxPrice: num(read(p, "maxPrice")),
    minYield: num(read(p, "minYield")),
    maxYield: num(read(p, "maxYield")),
    tenure: tenure === "freehold" || tenure === "leasehold" ? tenure : undefined,
    access: ACCESS.find((a) => a.id === access)?.id,
    minIncome: num(read(p, "minIncome")),
    minSize: num(read(p, "minSize")),
    sort: SORTS.some((s) => s.id === sort) ? (sort as SortId) : d.sort,
    limit: limit && limit >= 1 ? Math.floor(limit) : undefined,
  };
}

/** Filters → query string. Defaults are left out to keep addresses short. */
export function toQuery(f: Filters, d: FilterDefaults): string {
  const p = new URLSearchParams();
  const set = (key: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") p.set(key, String(v));
  };
  set("region", f.regions.join(","));
  set("country", f.countries.join(","));
  set("asset", f.assets.join(","));
  set("q", f.q);
  set("minPrice", f.minPrice);
  set("maxPrice", f.maxPrice);
  set("minYield", f.minYield);
  set("maxYield", f.maxYield);
  set("tenure", f.tenure);
  set("access", f.access);
  set("minIncome", f.minIncome);
  set("minSize", f.minSize);
  if (f.ccy !== d.ccy) set("ccy", f.ccy);
  if (f.sort !== d.sort) set("sort", f.sort);
  set("limit", f.limit);
  return p.toString().replace(/%2C/g, ",");
}

// --- Matching ----------------------------------------------------------------

/** Filters on details that sit behind the NDA (locked deals can't match these). */
function hasDetailFilters(f: Filters, skip?: Facet) {
  return (
    (skip !== "countries" && f.countries.length > 0) ||
    f.q !== "" ||
    f.minYield != null ||
    f.maxYield != null ||
    f.tenure != null ||
    f.minIncome != null ||
    f.minSize != null
  );
}

/**
 * Spellings that should find the same thing: "datacenters", "data center",
 * "data-centre" and "Data centre" all become "datacentre"; US "center" → "centre".
 */
const SAME_WORD: [RegExp, string][] = [
  [/\bdata[\s-]*cent(?:er|re)s?\b/g, "datacentre"],
  [/\bcenters?\b/g, "centre"],
];

function normaliseText(s: string) {
  let t = s.toLowerCase();
  for (const [re, to] of SAME_WORD) t = t.replace(re, to);
  return t;
}

function matchesText(p: Property, q: string) {
  const haystack = normaliseText(
    [
      p.name,
      p.city,
      p.country,
      p.subType,
      p.summary,
      p.strategy,
      p.address,
      p.tenants,
      regionLabel(p.region),
      assetClassLabel(p.assetClass, true), // short label: the long one says "Data Centres" for every industrial asset
    ].join(" "),
  );
  // Every word must appear; a plural also finds the singular ("hotels" → "hotel").
  return normaliseText(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word) || (word.length > 3 && word.endsWith("s") && haystack.includes(word.slice(0, -1))));
}

type Facet = "regions" | "assets" | "countries";

/** Does a listing pass the filters? `skip` ignores one filter, for the facet counts. */
export function matches(l: Listing, f: Filters, skip?: Facet): boolean {
  if (skip !== "regions" && f.regions.length && !f.regions.includes(regionOf(l))) return false;
  if (skip !== "assets" && f.assets.length && !f.assets.includes(assetOf(l))) return false;
  if (f.access) {
    const confidential = l.locked || l.property.confidential;
    if (confidential !== (f.access !== "open")) return false;
    if (f.access === "signed" && l.locked) return false;
  }
  const minUsd = f.minPrice != null ? millionsToUsd(f.minPrice, f.ccy) : undefined;
  const maxUsd = f.maxPrice != null ? millionsToUsd(f.maxPrice, f.ccy) : undefined;

  if (l.locked) {
    // Only the price guide is known: keep the deal if its band overlaps the range.
    const band = l.teaser.bandUsd;
    if ((minUsd != null || maxUsd != null) && !band) return false;
    if (band && minUsd != null && band[1] < minUsd) return false;
    if (band && maxUsd != null && band[0] > maxUsd) return false;
    return !hasDetailFilters(f, skip);
  }

  const p = l.property;
  if (skip !== "countries" && f.countries.length && !f.countries.includes(p.country)) return false;
  if (f.q && !matchesText(p, f.q)) return false;
  // A figure that is not published (price on application, rent not stated,
  // size given as rooms) can't be shown to meet a filter, so it is excluded.
  if (minUsd != null && (p.priceUsd == null || p.priceUsd < minUsd)) return false;
  if (maxUsd != null && (p.priceUsd == null || p.priceUsd > maxUsd)) return false;
  // Development deals have no yield yet, so any yield filter excludes them.
  if (f.minYield != null && (p.yield == null || p.yield < f.minYield)) return false;
  if (f.maxYield != null && (p.yield == null || p.yield > f.maxYield)) return false;
  if (f.tenure && p.tenure !== f.tenure) return false;
  if (f.minIncome != null && (p.netIncomeUsd == null || p.netIncomeUsd < millionsToUsd(f.minIncome, f.ccy))) return false;
  if (f.minSize != null && (p.size == null || p.size < f.minSize)) return false;
  return true;
}

// --- Sorting -----------------------------------------------------------------

// Missing values sort last in every direction (null → undefined → handled below).
const priceOf = (l: Listing) =>
  l.locked
    ? l.teaser.bandUsd && (l.teaser.bandUsd[0] + l.teaser.bandUsd[1]) / 2
    : l.property.priceUsd;
const yieldOf = (l: Listing) => (l.locked ? null : l.property.yield);
const incomeOf = (l: Listing) => (l.locked ? null : l.property.netIncomeUsd);

/** Compares two optional numbers, missing ones last; dir 1 = ascending, -1 = descending. */
function byNumber(a: number | null, b: number | null, dir: 1 | -1) {
  if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
  return (a - b) * dir;
}
const listedOf = (l: Listing) => (l.locked ? l.teaser.listedAt : l.property.listedAt);

const newestFirst = (a: Listing, b: Listing) => listedOf(b).localeCompare(listedOf(a));

const COMPARE: Record<SortId, (a: Listing, b: Listing) => number> = {
  match: (a, b) => b.match - a.match || byNumber(yieldOf(a), yieldOf(b), -1),
  newest: newestFirst,
  "yield-desc": (a, b) => byNumber(yieldOf(a), yieldOf(b), -1),
  "price-asc": (a, b) => byNumber(priceOf(a), priceOf(b), 1),
  "price-desc": (a, b) => byNumber(priceOf(a), priceOf(b), -1),
  "income-desc": (a, b) => byNumber(incomeOf(a), incomeOf(b), -1),
};

/** Filter, sort and (optionally) cut to the top N. */
export function applyFilters(listings: Listing[], f: Filters): Listing[] {
  const sorted = listings
    .filter((l) => matches(l, f))
    .sort((a, b) => COMPARE[f.sort](a, b) || newestFirst(a, b));
  return f.limit ? sorted.slice(0, f.limit) : sorted;
}

/**
 * How many results each choice would give, with all other filters applied:
 * the numbers beside each region, asset class and country in the panel.
 */
export function facetCounts(listings: Listing[], f: Filters) {
  const regions = {} as Record<RegionId, number>;
  const assets = {} as Record<AssetClassId, number>;
  const countries = new Map<string, number>();
  for (const l of listings) {
    if (matches(l, f, "regions")) regions[regionOf(l)] = (regions[regionOf(l)] ?? 0) + 1;
    if (matches(l, f, "assets")) assets[assetOf(l)] = (assets[assetOf(l)] ?? 0) + 1;
    if (!l.locked && matches(l, f, "countries")) {
      countries.set(l.property.country, (countries.get(l.property.country) ?? 0) + 1);
    }
  }
  return {
    regions,
    assets,
    countries: [...countries].sort(([a], [b]) => a.localeCompare(b)),
  };
}

/** Number of confidential deals hidden only because a filter needs NDA details. */
export function hiddenLockedCount(listings: Listing[], f: Filters) {
  if (!hasDetailFilters(f)) return 0;
  const loose: Filters = {
    ...f,
    countries: [],
    q: "",
    minYield: undefined,
    maxYield: undefined,
    tenure: undefined,
    minIncome: undefined,
    minSize: undefined,
  };
  return listings.filter((l) => l.locked && matches(l, loose)).length;
}
