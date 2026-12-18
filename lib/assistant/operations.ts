import { millionsToUsd, parseFilters, type FilterDefaults, type Filters } from "@/lib/filters";
import { REGIONS, type RegionId } from "@/lib/taxonomy";
import type { Currency } from "@/lib/types";
import { coherentPlaces, NO_PLACES, withoutCountries, type Places } from "./places";

// How a message changes the current search, as explicit operations instead of
// "the AI returns the whole filter set again". The AI (or the built-in reader)
// says WHAT changes; this file is the one place that applies it, so both paths
// behave the same:
//   mode "refine" = RETAIN the current filters, "new" = RESET them first
//   set           = SET / REPLACE individual filters
//   remove        = REMOVE filters ("no price limit")
//   excludeRegions= EXCLUDE regions ("not in Europe")
//   excludeCountries = EXCLUDE countries ("not in Germany")
//   anywhere      = drop the geography ("not just Europe", "globally")
// The investor's saved mandate is never changed here: a mandate search only
// starts from it.

export type FilterKey =
  | "regions"
  | "countries"
  | "assets"
  | "q"
  | "price"
  | "minPrice"
  | "maxPrice"
  | "yield"
  | "minYield"
  | "maxYield"
  | "tenure"
  | "access"
  | "minIncome"
  | "minSize"
  | "sort"
  | "limit";

export const FILTER_KEYS: FilterKey[] = ["regions", "countries", "assets", "q", "price", "minPrice", "maxPrice", "yield", "minYield", "maxYield", "tenure", "access", "minIncome", "minSize", "sort", "limit"];

export type FilterOps = {
  mode: "refine" | "new";
  set: Partial<Filters>;
  remove: FilterKey[];
  excludeRegions: RegionId[];
  excludeCountries: string[];
  anywhere: boolean;
};

export const NO_OPS: FilterOps = { mode: "refine", set: {}, remove: [], excludeRegions: [], excludeCountries: [], anywhere: false };

const ALL_REGIONS = REGIONS.map((r) => r.id) as RegionId[];
const round = (v: number) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

/** Changes the app made on its own while applying the operations, said in the reply. */
export type Adjustment = string;

export function applyOps(base: Filters, ops: FilterOps, d: FilterDefaults, places: Places = NO_PLACES): { filters: Filters; adjustments: Adjustment[] } {
  const blank = parseFilters(new URLSearchParams(""), d);
  // A new search keeps the currency the investor was working in.
  const f: Filters = ops.mode === "new" ? { ...blank, ccy: base.ccy } : { ...base, regions: [...base.regions], countries: [...base.countries], assets: [...base.assets] };
  const from = ops.mode === "new" ? { ...blank, ccy: base.ccy } : base;

  for (const k of ops.remove) {
    if (k === "regions") { f.regions = []; f.countries = []; }
    else if (k === "countries") f.countries = [];
    else if (k === "assets") f.assets = [];
    else if (k === "q") f.q = "";
    else if (k === "price") { f.minPrice = undefined; f.maxPrice = undefined; }
    else if (k === "yield") { f.minYield = undefined; f.maxYield = undefined; }
    else if (k === "sort") f.sort = d.sort;
    else if (k === "tenure") f.tenure = undefined;
    else if (k === "access") f.access = undefined;
    else f[k] = undefined;
  }
  if (ops.anywhere) { f.regions = []; f.countries = []; }

  const s = ops.set;
  if (s.regions) { f.regions = [...s.regions]; f.countries = s.countries ? [...s.countries] : []; }
  else if (s.countries) f.countries = [...s.countries];
  if (s.assets) f.assets = [...s.assets];
  for (const k of ["q", "minPrice", "maxPrice", "minYield", "maxYield", "tenure", "access", "minIncome", "minSize", "sort", "limit"] as const) {
    if (s[k] !== undefined) (f as Record<string, unknown>)[k] = s[k];
  }

  if (ops.excludeRegions.length) f.regions = leaveOut(f, ops.excludeRegions);
  // Every region selected is the same as no restriction.
  if (f.regions.length === ALL_REGIONS.length) f.regions = [];
  if (ops.excludeCountries.length) f.countries = withoutCountries(f, ops.excludeCountries, places);
  coherentPlaces(f, s, places);

  const adjustments = reconcile(from, f, s, ops.remove);
  return { filters: f, adjustments };
}

/**
 * The regions left once some are excluded. "Not in Europe" while looking only
 * at Europe means everywhere else, never "no restriction". Clears the countries.
 */
export function leaveOut(f: Filters, excluded: RegionId[]): RegionId[] {
  f.countries = [];
  const rest = f.regions.filter((r) => !excluded.includes(r));
  return rest.length ? rest : ALL_REGIONS.filter((r) => !excluded.includes(r));
}

/**
 * Keeps a search consistent after a change:
 * - money: amounts without a currency inherit the current one; when the
 *   currency changes, bounds kept from before are converted with the portal's
 *   own FX rates (never silently re-read in the new currency);
 * - a new upper bound below a kept lower bound (or the reverse) drops the kept
 *   one, unless both were given together as a range.
 * `set`: what the message itself set. Returns what was adjusted, for the reply.
 */
export function reconcile(before: Filters, f: Filters, set: Partial<Filters>, removed: FilterKey[] = []): Adjustment[] {
  const out: Adjustment[] = [];
  const moneySet = set.minPrice !== undefined || set.maxPrice !== undefined || set.minIncome !== undefined;
  const newCcy: Currency = set.ccy ?? (moneySet ? before.ccy : before.ccy);
  f.ccy = newCcy;
  if (newCcy !== before.ccy) {
    const convert = (v: number) => round(millionsToUsd(v, before.ccy) / millionsToUsd(1, newCcy));
    for (const k of ["minPrice", "maxPrice", "minIncome"] as const) {
      if (set[k] === undefined && !removed.includes(k) && f[k] != null) {
        const was = f[k]!;
        f[k] = convert(was);
        out.push(`kept your ${k === "minPrice" ? "minimum price" : k === "maxPrice" ? "maximum price" : "minimum income"} of ${was}m ${before.ccy}, converted to ${f[k]}m ${newCcy}`);
      }
    }
  }
  const bound = (lo: "minYield" | "minPrice", hi: "maxYield" | "maxPrice", what: string, unit: (v: number) => string) => {
    if (f[lo] == null || f[hi] == null || f[lo]! < f[hi]!) return;
    if (set[hi] !== undefined && set[lo] === undefined) {
      out.push(`removed the earlier minimum ${what} of ${unit(f[lo]!)}, which conflicts with the new maximum`);
      f[lo] = undefined;
    } else if (set[lo] !== undefined && set[hi] === undefined) {
      out.push(`removed the earlier maximum ${what} of ${unit(f[hi]!)}, which conflicts with the new minimum`);
      f[hi] = undefined;
    } else if (f[lo]! > f[hi]!) {
      [f[lo], f[hi]] = [f[hi], f[lo]];
    }
  };
  bound("minYield", "maxYield", "yield", (v) => `${v}%`);
  bound("minPrice", "maxPrice", "price", (v) => `${v}m ${f.ccy}`);
  return out;
}
