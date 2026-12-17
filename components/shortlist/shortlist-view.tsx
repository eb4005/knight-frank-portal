"use client";

import { Heart } from "lucide-react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CompareDock } from "@/components/portal/compare-tray";
import { OpportunityGrid } from "@/components/portal/opportunity-grid";
import { ViewSwitch } from "@/components/portal/portal";
import { ResultsList } from "@/components/portal/results-list";
import { useShortlist } from "@/components/property/use-shortlist";
import { applyFilters, listingId, parseFilters, SORTS, type FilterDefaults, type Listing, type SortId } from "@/lib/filters";
import { parseView } from "@/lib/portal-view";
import type { Mandate } from "@/lib/types";

/** How long a removed card stays while it fades out (matches .kf-leaving). */
const LEAVE_MS = 280;

/**
 * The investor's favourites, in the Opportunities design: the same cards,
 * grid, Compare dock and comparison dialog, sorted or listed over the saved
 * deals only. Saved ids live in this browser (useShortlist), as before.
 */
export function ShortlistView({
  userId,
  listings,
  defaults,
  mandate,
}: {
  userId: string;
  listings: Listing[];
  defaults: FilterDefaults;
  mandate?: Mandate;
}) {
  const { ids } = useShortlist(userId);
  const view = parseView(useSearchParams().get("view")) === "list" ? "list" : "cards";
  const [sort, setSort] = useState<SortId | "saved">("saved");
  const byId = useMemo(() => new Map(listings.map((l) => [listingId(l), l])), [listings]);
  const lookup = useMemo(
    () => new Map(listings.flatMap((l) => (l.locked ? [] : [[l.property.id, l.property] as const]))),
    [listings],
  );

  // A removed favourite stays a moment while it fades, then the grid closes up.
  const leavingIds = useLeaving(ids);
  const saved = useMemo(() => {
    const kept = ids.map((id) => byId.get(id)).filter((l): l is Listing => !!l);
    if (sort === "saved") return kept;
    return applyFilters(kept, parseFilters({ sort }, defaults));
  }, [ids, byId, sort, defaults]);
  const shown = useMemo(() => {
    if (!leavingIds.size) return saved;
    // Put each leaving card back where it was, so it fades in place.
    const out = [...saved];
    for (const { id, index } of [...leavingIds.values()].sort((a, b) => a.index - b.index)) {
      const l = byId.get(id);
      if (l) out.splice(Math.min(index, out.length), 0, l);
    }
    return out;
  }, [saved, leavingIds, byId]);
  const leaving = useMemo(() => new Set(leavingIds.keys()), [leavingIds]);

  const sorts = SORTS.filter((s) => s.id !== "match" || mandate);
  const count = saved.length;

  return (
    <div className="mx-auto w-full max-w-[1500px] flex-1 px-[4%]">
      <section className="py-7" aria-labelledby="shortlist-title">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 id="shortlist-title" className="text-[30px] leading-[1.15] text-ink md:text-[36px] md:leading-[42px]">
              My shortlist
            </h1>
            <p className="text-[20px] leading-none tabular-nums text-muted-foreground" aria-live="polite">
              {count}
              <span className="sr-only"> saved {count === 1 ? "opportunity" : "opportunities"}</span>
            </p>
          </div>

          {count > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <ViewSwitch view={view} views={["cards", "list"]} />
              <span aria-hidden className="mx-1.5 hidden h-6 w-px bg-[#d9ddd7] sm:block" />
              <label className="flex items-center">
                <span className="sr-only">Sort saved opportunities</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortId | "saved")}
                  className="h-[38px] min-w-[140px] rounded-[5px] border border-[#c9cfc9] bg-white px-3 text-[13.5px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson sm:min-w-[160px]"
                >
                  <option value="saved">Date saved</option>
                  {sorts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="@container mt-[22px]">
          {count === 0 && !leaving.size ? (
            <EmptyState />
          ) : view === "list" ? (
            <ResultsList results={saved} userId={userId} />
          ) : (
            <OpportunityGrid listings={shown} userId={userId} mandate={mandate} leaving={leaving} />
          )}
        </div>

        <CompareDock lookup={lookup} mandate={mandate} />
      </section>
    </div>
  );
}

/**
 * Ids just removed from the saved list, with their old position, kept for
 * LEAVE_MS so the card can fade where it was. Worked out during render (not in
 * an effect) so the card never vanishes for a frame before fading.
 */
function useLeaving(ids: string[]) {
  const key = ids.join(",");
  const [prev, setPrev] = useState({ key, ids });
  const [leaving, setLeaving] = useState(new Map<string, { id: string; index: number }>());
  if (prev.key !== key) {
    const gone = prev.ids.filter((id) => !ids.includes(id));
    setPrev({ key, ids });
    if (gone.length) {
      const next = new Map(leaving);
      gone.forEach((id) => next.set(id, { id, index: prev.ids.indexOf(id) }));
      setLeaving(next);
    }
  }
  useEffect(() => {
    if (!leaving.size) return;
    const timer = setTimeout(() => setLeaving(new Map()), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  return leaving;
}

function EmptyState() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <Heart aria-hidden className="size-9 text-[#103b2e]" strokeWidth={1} />
      <h2 className="mt-5 font-heading text-[26px] leading-tight text-ink">Your shortlist is empty</h2>
      <p className="mt-2 text-[14px] text-muted-foreground">
        Save opportunities to review, compare and return to them at any time.
      </p>
      <Link
        href="/portal"
        className="mt-6 inline-flex h-[38px] items-center rounded-[5px] bg-[#103b2e] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#0b2b21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson"
      >
        Browse opportunities
      </Link>
    </div>
  );
}
