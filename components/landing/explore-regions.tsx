"use client";

import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import type { RegionId } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import type { RegionStat } from "./region-globe";

// WebGL only runs in the browser; the list below works without it.
const RegionGlobe = dynamic(() => import("./region-globe").then((m) => m.RegionGlobe), { ssr: false });

/**
 * Globe + region list, kept in sync: hovering or selecting in one highlights
 * the other. Selecting a region (marker or row) shows an "Explore" link that
 * opens the portal filtered to it. On small screens only the list shows.
 */
export function ExploreRegions({ stats, initial }: { stats: RegionStat[]; initial: RegionId | null }) {
  const [selected, setSelected] = useState<RegionId | null>(initial);
  const [hovered, setHovered] = useState<RegionId | null>(null);
  const current = stats.find((s) => s.id === selected);

  return (
    <div className="flex items-center justify-end gap-6">
      <div className="relative hidden aspect-square w-full max-w-[500px] lg:block">
        <RegionGlobe stats={stats} selected={selected} hovered={hovered} onHover={setHovered} onSelect={setSelected} />
      </div>

      <div className="w-full shrink-0 lg:w-[200px]">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white/60">Regions</p>
        <ul>
          {stats.map((s) => {
            const on = s.id === selected;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected(s.id)}
                  onMouseEnter={() => setHovered(s.id)}
                  onMouseLeave={() => setHovered(null)}
                  className={cn(
                    "flex w-full items-center justify-between border-b border-white/12 py-2.5 text-left text-[13px] transition-colors",
                    on || hovered === s.id ? "text-white" : "text-white/75",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {s.label}
                    {s.inMandate && <span className="sr-only">(in your mandate)</span>}
                    {s.inMandate && <span aria-hidden className="size-1 rounded-full bg-white/70" />}
                  </span>
                  <span className={cn("tabular-nums", on ? "text-crimson" : "text-white/55")}>{s.count}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {current && (
          <Link
            href={`/portal?region=${current.id}`}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-crimson px-4 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-crimson-dark"
          >
            Explore {current.label} <ArrowRight className="size-4" />
          </Link>
        )}
        <p className="mt-3 text-[11px] text-white/50">
          <span aria-hidden className="mr-1.5 inline-block size-1 rounded-full bg-white/70 align-middle" />
          In your mandate
        </p>
      </div>
    </div>
  );
}
