"use client";

import { LayoutGrid, List, Lock, Map as MapIcon, PanelLeftClose, PanelLeftOpen, SearchX, SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { ListingCard } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  applyFilters,
  facetCounts,
  hiddenLockedCount,
  listingId,
  SORTS,
  type FilterDefaults,
  type Filters,
  type Listing,
  type SortId,
} from "@/lib/filters";
import { formatMoney } from "@/lib/format";
import { parseView, type ViewId } from "@/lib/portal-view";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FilterPanel } from "./filter-panel";
import { ResultsList } from "./results-list";
import { ResultsMap } from "./results-map";
import { CLEARED, useFilters, type UpdateFilters } from "./use-filters";

/**
 * The listings portal. All filtering happens here in the browser over the
 * listings the server allowed this user to see, so results update instantly.
 */
export function Portal({
  listings,
  defaults,
  mandate,
  userId,
}: {
  listings: Listing[];
  defaults: FilterDefaults;
  mandate?: Mandate;
  /** Investors: enables the save heart on cards. */
  userId?: string;
}) {
  const { filters: f, update } = useFilters(defaults);
  const view = parseView(useSearchParams().get("view"));
  const [filtersHidden, setFiltersHidden] = useFiltersHidden();

  const all = useMemo(() => applyFilters(listings, { ...f, limit: undefined }), [listings, f]);
  const results = f.limit ? all.slice(0, f.limit) : all;
  const facets = useMemo(() => facetCounts(listings, f), [listings, f]);
  const hidden = useMemo(() => hiddenLockedCount(listings, f), [listings, f]);
  const chips = activeChips(f);
  const sorts = SORTS.filter((s) => s.id !== "match" || mandate);

  const panel = (
    <FilterPanel
      filters={f}
      update={update}
      facets={facets}
      mandate={mandate}
      activeCount={chips.length}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-10 px-5 md:px-8 xl:px-12">
      {/* Desktop: filters stay in view while the results scroll (68px = header height). */}
      <aside
        id="filter-sidebar"
        className={cn(
          "sticky top-[68px] -ml-2.5 hidden h-[calc(100dvh-68px)] w-[17.25rem] shrink-0 overflow-y-auto py-8 pl-2.5 pr-1",
          !filtersHidden && "lg:block",
        )}
      >
        {panel}
      </aside>

      <section className="min-w-0 flex-1 py-8" aria-labelledby="results-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Opportunities
            </p>
            <h1 id="results-title" className="mt-2 text-3xl text-ink md:text-[40px] md:leading-tight">
              {title(f)}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
              {f.limit && all.length > f.limit
                ? `Top ${f.limit} of ${all.length} opportunities`
                : `${all.length} ${all.length === 1 ? "opportunity" : "opportunities"}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop: hide the filter column to give the results the full width (remembered). */}
            <Button
              variant="outline"
              className="hidden lg:inline-flex"
              aria-controls="filter-sidebar"
              aria-expanded={!filtersHidden}
              onClick={() => setFiltersHidden(!filtersHidden)}
            >
              {filtersHidden ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              {filtersHidden ? "Show filters" : "Hide filters"}
              {filtersHidden && chips.length > 0 && (
                <span className="ml-0.5 rounded-full bg-ink px-1.5 text-[11px] text-white">{chips.length}</span>
              )}
            </Button>
            <ViewSwitch view={view} />
            {/* Mobile and tablet: the same filters in a slide-over panel. */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="lg:hidden">
                  <SlidersHorizontal className="size-4" />
                  Filters
                  {chips.length > 0 && (
                    <span className="ml-0.5 rounded-full bg-ink px-1.5 text-[11px] text-white">
                      {chips.length}
                    </span>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[88vw] max-w-sm gap-0 overflow-y-auto">
                <SheetHeader className="sr-only">
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>Refine the opportunities shown.</SheetDescription>
                </SheetHeader>
                <div className="flex-1 p-5 pt-6">{panel}</div>
                <div className="sticky bottom-0 border-t bg-white p-4">
                  <SheetClose asChild>
                    <Button size="lg" className="w-full">
                      Show {results.length} {results.length === 1 ? "result" : "results"}
                    </Button>
                  </SheetClose>
                </div>
              </SheetContent>
            </Sheet>

            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="hidden sm:inline">Sort</span>
              <select
                value={f.sort}
                onChange={(e) => update({ sort: e.target.value as SortId })}
                className="h-9 rounded-lg border bg-white px-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              >
                {sorts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {chips.length > 0 && <Chips chips={chips} update={update} />}

        {results.length === 0 ? (
          <EmptyState onClear={() => update(CLEARED)} />
        ) : view === "map" ? (
          <ResultsMap results={results} />
        ) : view === "list" ? (
          <ResultsList results={results} userId={userId} />
        ) : (
          <div className={cn("kf-results-grid mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3", filtersHidden && "lg:grid-cols-3 xl:grid-cols-4")}>
            {results.map((l, i) => (
              <ListingCard key={listingId(l)} listing={l} priority={i < 3} userId={userId} />
            ))}
          </div>
        )}

        {hidden > 0 && (
          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <Lock className="mt-px size-3.5 shrink-0" />
            {hidden} confidential {hidden === 1 ? "opportunity is" : "opportunities are"} not
            shown, because these filters use details released only under NDA.
          </p>
        )}

        <p className="mt-10 text-xs text-muted-foreground">
          UK listings: Knight Frank Private Office tracker, October 2024, figures as published.
          Other regions: fictional sample data. Prices are shown in each listing&apos;s own
          currency; price filters convert at fixed demo exchange rates.
        </p>
      </section>
    </div>
  );
}

/** "Industrial & Logistics in Europe", "Hotels in Asia & Australia", "All opportunities". */
function title(f: Filters) {
  const what =
    f.assets.length === 1
      ? assetClassLabel(f.assets[0], true)
      : f.assets.length > 1
        ? f.assets.map((a) => assetClassLabel(a, true)).join(" & ")
        : "All opportunities";
  const where =
    f.countries.length === 1
      ? f.countries[0]
      : f.regions.length
        ? f.regions.map(placeLabel).join(" & ")
        : "";
  if (!where) return what;
  return `${what === "All opportunities" ? "Opportunities" : what} in ${where}`;
}

/** "the UK", "the Middle East", "Europe". */
function placeLabel(r: Filters["regions"][number]) {
  const label = regionLabel(r);
  return ["uk", "usa", "middle-east", "rest-of-world"].includes(r) ? `the ${label}` : label;
}

type Chip = { key: string; label: string; clear: Partial<Filters> };

/** One removable chip per active filter. */
function activeChips(f: Filters): Chip[] {
  const money = (m: number) => formatMoney(m * 1e6, f.ccy);
  const range = (min: string | undefined, max: string | undefined) =>
    min && max ? `${min}–${max}` : min ? `≥ ${min}` : `≤ ${max}`;
  const chips: Chip[] = [
    ...f.regions.map((r) => ({
      key: `r-${r}`,
      label: regionLabel(r),
      clear: { regions: f.regions.filter((x) => x !== r), countries: [] },
    })),
    ...f.countries.map((c) => ({
      key: `c-${c}`,
      label: c,
      clear: { countries: f.countries.filter((x) => x !== c) },
    })),
    ...f.assets.map((a) => ({
      key: `a-${a}`,
      label: assetClassLabel(a, true),
      clear: { assets: f.assets.filter((x) => x !== a) },
    })),
  ];
  if (f.q) chips.push({ key: "q", label: `“${f.q}”`, clear: { q: "" } });
  if (f.minPrice != null || f.maxPrice != null)
    chips.push({
      key: "price",
      label: `Price ${range(
        f.minPrice != null ? money(f.minPrice) : undefined,
        f.maxPrice != null ? money(f.maxPrice) : undefined,
      )}`,
      clear: { minPrice: undefined, maxPrice: undefined },
    });
  if (f.minYield != null || f.maxYield != null)
    chips.push({
      key: "yield",
      label: `Yield ${range(
        f.minYield != null ? `${f.minYield}%` : undefined,
        f.maxYield != null ? `${f.maxYield}%` : undefined,
      )}`,
      clear: { minYield: undefined, maxYield: undefined },
    });
  if (f.tenure)
    chips.push({
      key: "tenure",
      label: f.tenure === "freehold" ? "Freehold" : "Leasehold",
      clear: { tenure: undefined },
    });
  if (f.minIncome != null)
    chips.push({
      key: "income",
      label: `Income ≥ ${money(f.minIncome)}`,
      clear: { minIncome: undefined },
    });
  if (f.minSize != null)
    chips.push({
      key: "size",
      label: `≥ ${f.minSize.toLocaleString("en-GB")} sq m`,
      clear: { minSize: undefined },
    });
  if (f.limit) chips.push({ key: "limit", label: `Top ${f.limit}`, clear: { limit: undefined } });
  return chips;
}

function Chips({ chips, update }: { chips: Chip[]; update: UpdateFilters }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => update(c.clear)}
          aria-label={`Remove filter: ${c.label}`}
          className="group inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white py-1 pl-3 pr-2 text-xs font-medium text-ink transition-colors hover:border-crimson/40"
        >
          {c.label}
          <X className="size-3.5 text-muted-foreground transition-colors group-hover:text-crimson" />
        </button>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          onClick={() => update(CLEARED)}
          className="px-2 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-crimson hover:underline"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

const VIEW_OPTIONS: { id: ViewId; label: string; Icon: typeof List }[] = [
  { id: "cards", label: "Cards", Icon: LayoutGrid },
  { id: "list", label: "List", Icon: List },
  { id: "map", label: "Map", Icon: MapIcon },
];

/** Cards | List | Map. The choice goes in the address (?view=), next to the filters. */
function ViewSwitch({ view }: { view: ViewId }) {
  const choose = (id: ViewId) => {
    const q = new URLSearchParams(window.location.search);
    if (id === "cards") q.delete("view");
    else q.set("view", id);
    const query = q.toString().replace(/%2C/g, ",");
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  };
  return (
    <div role="group" aria-label="Show results as" className="flex h-9 rounded-lg border bg-white p-0.5">
      {VIEW_OPTIONS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => choose(id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink",
            view === id ? "bg-ink text-white" : "text-muted-foreground hover:text-ink",
          )}
        >
          <Icon className="size-4" />
          <span className="hidden sm:inline">{label}</span>
          <span className="sr-only sm:hidden">{label}</span>
        </button>
      ))}
    </div>
  );
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-lg border border-dashed bg-white px-6 py-16 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-warm-2">
        <SearchX className="size-5 text-ink" />
      </span>
      <h2 className="mt-4 font-heading text-xl text-ink">No opportunities match</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        Try removing a filter, or widen the price or yield range. Your Knight Frank
        advisor can also tell you about deals not yet on the platform.
      </p>
      <Button variant="outline" className="mt-5" onClick={onClear}>
        Clear all filters
      </Button>
    </div>
  );
}

// ─── Filter column shown or hidden (desktop), remembered in this browser ─────

const FILTERS_KEY = "kf_filters_hidden";
const filterListeners = new Set<() => void>();

function useFiltersHidden() {
  const hidden = useSyncExternalStore(
    (l) => {
      filterListeners.add(l);
      return () => filterListeners.delete(l);
    },
    () => {
      try {
        return localStorage.getItem(FILTERS_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const set = (v: boolean) => {
    try {
      localStorage.setItem(FILTERS_KEY, v ? "1" : "0");
    } catch {
      /* storage blocked: only this page view changes */
    }
    filterListeners.forEach((l) => l());
  };
  return [hidden, set] as const;
}
