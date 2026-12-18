import {
  ACCESS,
  FILTER_CURRENCIES,
  SORTS,
  type FilterDefaults,
  type Filters,
  type SortId,
} from "@/lib/filters";
import { ASSET_CLASSES, REGIONS, type AssetClassId, type RegionId } from "@/lib/taxonomy";
import type { Currency } from "@/lib/types";

// What the assistant decides a message means, before any data is touched.
// Both the AI and the built-in parser produce an Intent; the app then runs the
// same filter code as the portal. The AI never searches or invents listings.

/** "contact": wants a call, meeting or the advisor. "other": not about the listings at all. */
export type Action = "search" | "compare" | "answer" | "contact" | "other";

/** The filters as the AI writes them: loose JSON that is checked before use. */
export type AiFilters = {
  regions?: unknown;
  assets?: unknown;
  countries?: unknown;
  q?: unknown;
  currency?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
  minYield?: unknown;
  maxYield?: unknown;
  tenure?: unknown;
  access?: unknown;
  minIncome?: unknown;
  minSize?: unknown;
  sort?: unknown;
  limit?: unknown;
};

export type Intent = {
  action: Action;
  filters: Filters;
  /** The built-in parser recognised nothing and fell back to searching the words as typed. */
  keywordOnly?: boolean;
  /** Changes the app made itself (a converted bound, a dropped conflicting one). */
  adjustments?: string[];
};

const asList = (v: unknown) => (Array.isArray(v) ? v : typeof v === "string" && v ? [v] : []).map(String);

/** A non-negative number within `max`, or undefined. */
function num(v: unknown, max: number) {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Turn the AI's JSON into a valid Filters object. Anything unknown or out of
 * range is dropped, so a confused or manipulated answer can't break the portal:
 * regions, asset classes, countries, currencies and sorts must be on our lists.
 */
export function toFilters(ai: AiFilters, d: FilterDefaults, knownCountries: string[]): Filters {
  const pick = <T extends string>(values: unknown, options: readonly { id: T; label: string }[]) =>
    [
      ...new Set(
        asList(values)
          .map((v) => options.find((o) => norm(o.id) === norm(v) || norm(o.label) === norm(v))?.id)
          .filter((x): x is T => !!x),
      ),
    ];

  const countries = [
    ...new Set(
      asList(ai.countries)
        .map((c) => knownCountries.find((k) => norm(k) === norm(c)))
        .filter((x): x is string => !!x),
    ),
  ];
  const ccy = String(ai.currency ?? "").toUpperCase();
  const sort = String(ai.sort ?? "");
  const limit = num(ai.limit, 50);
  let minPrice = num(ai.minPrice, 100_000);
  let maxPrice = num(ai.maxPrice, 100_000);
  if (minPrice != null && maxPrice != null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  let minYield = num(ai.minYield, 30);
  let maxYield = num(ai.maxYield, 30);
  if (minYield != null && maxYield != null && minYield > maxYield) [minYield, maxYield] = [maxYield, minYield];

  return {
    regions: pick<RegionId>(ai.regions, REGIONS),
    assets: pick<AssetClassId>(ai.assets, ASSET_CLASSES),
    countries,
    q: typeof ai.q === "string" ? ai.q.trim().slice(0, 60) : "",
    ccy: FILTER_CURRENCIES.includes(ccy as Currency) ? (ccy as Currency) : d.ccy,
    minPrice: minPrice || undefined,
    maxPrice,
    minYield: minYield || undefined,
    maxYield,
    access: ACCESS.find((a) => a.id === ai.access)?.id,
    tenure: ai.tenure === "freehold" || ai.tenure === "leasehold" ? ai.tenure : undefined,
    minIncome: num(ai.minIncome, 10_000) || undefined,
    minSize: num(ai.minSize, 10_000_000) || undefined,
    sort: SORTS.some((s) => s.id === sort) ? (sort as SortId) : d.sort,
    limit: limit && limit >= 1 ? Math.floor(limit) : undefined,
  };
}

export function toAction(v: unknown): Action {
  return v === "compare" || v === "answer" || v === "contact" || v === "other" ? v : "search";
}
