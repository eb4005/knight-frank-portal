"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { type FilterDefaults, type Filters, parseFilters, toQuery } from "@/lib/filters";

/**
 * The portal's filter state, read from and written to the page address.
 * Updates use the browser History API, which Next.js keeps in sync with
 * useSearchParams: results change instantly with no server round trip, and
 * the back button steps through previous searches.
 */
export function useFilters(defaults: FilterDefaults) {
  const params = useSearchParams();
  const { sort, ccy } = defaults;
  const filters = useMemo(() => parseFilters(params, { sort, ccy }), [params, sort, ccy]);

  const update = useCallback(
    (patch: Partial<Filters>, mode: "push" | "replace" = "push") => {
      const current = parseFilters(new URLSearchParams(window.location.search), { sort, ccy });
      const next = { ...current, ...patch };
      // A "top N" cut (set by the AI assistant) ends as soon as the user refines the search.
      if (!("limit" in patch)) next.limit = undefined;
      const view = new URLSearchParams(window.location.search).get("view");
      let query = toQuery(next, { sort, ccy });
      // Keep the chosen view (list or map) while the filters change.
      if (view && view !== "cards") query = query ? `${query}&view=${view}` : `view=${view}`;
      const url = query ? `?${query}` : window.location.pathname;
      if (mode === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [sort, ccy],
  );

  return { filters, update };
}

export type UpdateFilters = ReturnType<typeof useFilters>["update"];

/** Every filter except sort order and currency, cleared. */
export const CLEARED: Partial<Filters> = {
  regions: [],
  countries: [],
  assets: [],
  q: "",
  minPrice: undefined,
  maxPrice: undefined,
  minYield: undefined,
  maxYield: undefined,
  tenure: undefined,
  access: undefined,
  minIncome: undefined,
  minSize: undefined,
  limit: undefined,
};
