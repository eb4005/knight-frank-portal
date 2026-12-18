"use client";

import { LayoutGrid, List, Lock, MapPin, SearchX, SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ACCESS,
  applyFilters,
  facetCounts,
  hiddenLockedCount,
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
import { CompareDock } from "./compare-tray";
import { FilterPanel } from "./filter-panel";
import { OpportunityGrid } from "./opportunity-grid";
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
  // Desktop: the filter column beside the results (closed by default, remembered).
  // Phones and tablets: the same filters in a slide-over drawer.
  const [filtersOpen, setFiltersOpen] = useFiltersOpen();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggleFilters = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setFiltersOpen(!filtersOpen);
    else setDrawerOpen(true);
  };

  const all = useMemo(() => applyFilters(listings, { ...f, limit: undefined }), [listings, f]);
  const results = f.limit ? all.slice(0, f.limit) : all;
  const facets = useMemo(() => facetCounts(listings, f), [listings, f]);
  const hidden = useMemo(() => hiddenLockedCount(listings, f), [listings, f]);
  const chips = activeChips(f);
  const sorts = SORTS.filter((s) => s.id !== "match" || mandate);
  // Deals that can be compared: the full listings this investor may see.
  const lookup = useMemo(
    () => new Map(listings.flatMap((l) => (l.locked ? [] : [[l.property.id, l.property] as const]))),
    [listings],
  );

  const panel = (
    <FilterPanel
      filters={f}
      update={update}
      facets={facets}
      mandate={mandate}
      investor={!!userId}
      activeCount={chips.length}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[1500px] flex-1 px-[4%]">
      <section className="py-7" aria-labelledby="results-title">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 id="results-title" className="text-[30px] leading-[1.15] text-ink md:text-[36px] md:leading-[42px]">
              {title(f)}
            </h1>
            {/* Shows "93"; screen readers hear "93 opportunities". */}
            <p className="text-[20px] leading-none tabular-nums text-muted-foreground" aria-live="polite">
              {f.limit && all.length > f.limit ? `Top ${f.limit} of ${all.length}` : all.length}
              <span className="sr-only"> {all.length === 1 && !f.limit ? "opportunity" : "opportunities"}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className={cn(TRIGGER, filtersOpen && "lg:border-[#103b2e] lg:bg-[#eef2ef] lg:text-[#103b2e]")}
              aria-controls="filter-sidebar"
              aria-expanded={filtersOpen}
              onClick={toggleFilters}
            >
              <SlidersHorizontal className="size-4" />
              <span className="hidden lg:inline">{filtersOpen ? "Hide filters" : "Filters"}</span>
              <span className="lg:hidden">Filters</span>
              {chips.length > 0 && <span className="tabular-nums"> · {chips.length}</span>}
            </button>
            <ViewSwitch view={view} />
            <span aria-hidden className="mx-1.5 hidden h-6 w-px bg-[#d9ddd7] sm:block" />
            <label className="flex items-center">
              <span className="sr-only">Sort</span>
              <select
                value={f.sort}
                onChange={(e) => update({ sort: e.target.value as SortId })}
                className="h-[38px] min-w-[140px] rounded-[5px] border border-[#c9cfc9] bg-white px-3 text-[13.5px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson sm:min-w-[160px]"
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

        <div className="mt-[22px] flex">
          {/* Desktop filter column: slides open to 260px beside the results (260ms). */}
          <aside
            id="filter-sidebar"
            aria-label="Filters"
            className={cn(
              "hidden shrink-0 overflow-clip transition-[width,margin,opacity,visibility] duration-[260ms] ease-out motion-reduce:[transition-duration:0s] lg:block",
              filtersOpen ? "visible mr-6 w-[260px] opacity-100" : "invisible mr-0 w-0 opacity-0",
            )}
          >
            <div className="sticky top-[84px] max-h-[calc(100dvh-100px-var(--kf-dock,0px))] w-[260px] overflow-y-auto rounded-lg border border-[#dce1db] bg-[#faf9f6] p-4 shadow-[0_4px_18px_#103b2e05]">
              {panel}
            </div>
          </aside>

          <div className="@container min-w-0 flex-1">
            {results.length === 0 ? (
              <EmptyState onClear={() => update(CLEARED)} />
            ) : view === "map" ? (
              <ResultsMap results={results} />
            ) : view === "list" ? (
              <ResultsList results={results} userId={userId} />
            ) : (
              <OpportunityGrid listings={results} userId={userId} mandate={mandate} />
            )}
          </div>
        </div>

        {/* Phones and tablets: the same filters in a drawer. */}
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="left" className="w-[88vw] max-w-sm gap-0 overflow-y-auto bg-[#faf9f6]">
            <SheetHeader className="sr-only">
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>Refine the opportunities shown.</SheetDescription>
            </SheetHeader>
            <div className="flex-1 p-5 pt-12">{panel}</div>
            <div className="sticky bottom-0 border-t bg-white p-4">
              <SheetClose asChild>
                <Button size="lg" className="w-full">
                  Show {results.length} {results.length === 1 ? "result" : "results"}
                </Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>

        {hidden > 0 && (
          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <Lock className="mt-px size-3.5 shrink-0" />
            {hidden} confidential {hidden === 1 ? "opportunity is" : "opportunities are"} not
            shown, because these filters use details released only under NDA.
          </p>
        )}

        <p className="mt-10 text-xs text-muted-foreground">
          UK listings: Knight Frank Private Office tracker, October 2024, figures as published.
          Other regions: illustrative listings. Prices are shown in each listing&apos;s own
          currency; price filters convert at fixed demo exchange rates.
        </p>
        <CompareDock lookup={lookup} mandate={mandate} />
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
  if (f.access)
    chips.push({
      key: "access",
      label: ACCESS.find((a) => a.id === f.access)!.label,
      clear: { access: undefined },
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
  { id: "map", label: "Map", Icon: MapPin },
];

/** Cards | List | Map. The choice goes in the address (?view=), next to the filters. */
export function ViewSwitch({ view, views = ["cards", "list", "map"] }: { view: ViewId; views?: ViewId[] }) {
  const choose = (id: ViewId) => {
    const q = new URLSearchParams(window.location.search);
    if (id === "cards") q.delete("view");
    else q.set("view", id);
    const query = q.toString().replace(/%2C/g, ",");
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  };
  return (
    <div role="group" aria-label="Show results as" className="flex h-[38px] gap-1">
      {VIEW_OPTIONS.filter((o) => views.includes(o.id)).map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => choose(id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[5px] px-2.5 text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson sm:px-3",
            view === id ? "bg-[#103b2e] text-white" : "text-ink hover:bg-[#efeee9]",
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

// The Filters trigger, outlined; dark green while the filter column is open.
const TRIGGER =
  "inline-flex h-[38px] items-center gap-1.5 rounded-[5px] border border-[#c9cfc9] bg-white px-3 text-[13.5px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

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

// ─── Filter column open or closed (desktop), remembered in this browser ─────

const FILTERS_KEY = "kf_filters_open";
const filterListeners = new Set<() => void>();

function useFiltersOpen() {
  const open = useSyncExternalStore(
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
  return [open, set] as const;
}
