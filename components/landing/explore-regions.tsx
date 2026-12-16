"use client";

import { ArrowRight, Globe2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { REGIONS, type RegionId } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { RegionGlobe } from "./region-globe";

/**
 * The landing hero: region list on the left, globe on the right, kept in sync.
 * Hovering a row turns the globe to that region; clicking either opens the
 * portal filtered to it. On small screens only the list shows.
 */
export function ExploreRegions({
  counts,
  mandateRegions,
  children,
}: {
  counts: Partial<Record<RegionId, number>>;
  mandateRegions: RegionId[];
  /** Greeting and mandate summary rendered by the server page. */
  children: React.ReactNode;
}) {
  const router = useRouter();
  // Row hovered in the list (also turns the globe) vs marker hovered on the globe.
  const [listActive, setListActive] = useState<RegionId | null>(null);
  const [globeHover, setGlobeHover] = useState<RegionId | null>(null);
  const active = listActive ?? globeHover;
  const open = (id: RegionId) => router.push(`/portal?region=${id}`);
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <section className="relative overflow-hidden bg-brand-navy text-white">
      {/* soft light behind the globe */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-1/2 hidden size-[900px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(143,179,232,0.16),transparent_60%)] lg:block"
      />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-6 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-14">
        <div className="flex flex-col">
          {children}

          <div className="mt-10">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-xl">Explore by region</h2>
              <span className="text-xs text-white/50">{total} opportunities</span>
            </div>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {REGIONS.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => open(r.id)}
                    onMouseEnter={() => setListActive(r.id)}
                    onMouseLeave={() => setListActive(null)}
                    onFocus={() => setListActive(r.id)}
                    onBlur={() => setListActive(null)}
                    className={cn(
                      "group flex w-full items-center justify-between rounded-md border border-white/10 bg-white/[0.04] px-4 py-3 text-left transition-colors",
                      "hover:border-white/30 hover:bg-white/10 focus-visible:border-white/50 focus-visible:outline-none",
                      active === r.id && "border-white/30 bg-white/10",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          mandateRegions.includes(r.id) ? "bg-brand-red" : "bg-white/40",
                        )}
                      />
                      <span className="text-sm font-medium">{r.label}</span>
                    </span>
                    <span className="flex items-center gap-3 text-sm tabular-nums text-white/60">
                      {counts[r.id] ?? 0}
                      <ArrowRight className="size-3.5 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {mandateRegions.length > 0 && (
              <p className="mt-3 flex items-center gap-2 text-xs text-white/50">
                <span className="size-1.5 rounded-full bg-brand-red" /> In your mandate
              </p>
            )}
          </div>
        </div>

        <div className="relative hidden lg:block">
          <div className="h-[540px] w-full">
            <RegionGlobe
              counts={counts}
              mandateRegions={mandateRegions}
              active={active}
              focus={listActive}
              onHover={setGlobeHover}
              onSelect={open}
            />
          </div>
          <p className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-1.5 text-xs text-white/40">
            <Globe2 className="size-3.5" /> Hover a region · click to explore
          </p>
        </div>
      </div>
    </section>
  );
}
