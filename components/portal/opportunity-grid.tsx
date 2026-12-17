"use client";

import { useLayoutEffect, useRef } from "react";
import { listingId, type Listing } from "@/lib/filters";
import type { Mandate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useEmerge } from "./emerge";
import { OpportunityCard } from "./opportunity-card";

/**
 * The Capital Access card grid, shared by Opportunities and Favourites:
 * 3 / 2 / 1 columns by the space available (so one or two cards keep their
 * normal width), a staggered fade-up as cards come into view, and, when a card
 * leaves, the remaining cards glide to their new places. `leaving` cards stay
 * for a moment while they fade out. All motion is off with reduced motion.
 */
export function OpportunityGrid({
  listings,
  userId,
  mandate,
  leaving,
  className,
}: {
  listings: Listing[];
  userId?: string;
  mandate?: Mandate;
  leaving?: Set<string>;
  className?: string;
}) {
  const gridRef = useEmerge(listings);
  // Only when cards can be removed in place (Favourites); filtering on
  // Opportunities simply redraws the grid as before.
  useGlide(gridRef, listings, !!leaving);
  return (
    <div
      ref={gridRef}
      className={cn("kf-results-grid grid gap-[22px] @[680px]:grid-cols-2 @[1050px]:grid-cols-3", className)}
    >
      {listings.map((l, i) => {
        const id = listingId(l);
        return (
          <div
            key={id}
            data-emerge
            data-glide={id}
            className={cn("flex min-w-0 flex-col [&>article]:flex-1", leaving?.has(id) && "kf-leaving")}
          >
            <OpportunityCard listing={l} priority={i < 3} userId={userId} mandate={mandate} />
          </div>
        );
      })}
    </div>
  );
}

/** When cards come or go, slide the others from where they were (a FLIP animation). */
function useGlide(ref: React.RefObject<HTMLDivElement | null>, trigger: unknown, on: boolean) {
  const last = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid || !on) return;
    // Positions relative to the grid, so scrolling the page never counts as a move.
    const origin = grid.getBoundingClientRect();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = new Map<string, { x: number; y: number }>();
    grid.querySelectorAll<HTMLElement>("[data-glide]").forEach((el) => {
      const rect = el.getBoundingClientRect();
      const pos = { x: rect.left - origin.left, y: rect.top - origin.top };
      now.set(el.dataset.glide!, pos);
      const before = last.current.get(el.dataset.glide!);
      if (reduce || !before || !el.animate) return;
      const dx = before.x - pos.x;
      const dy = before.y - pos.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
        duration: 380,
        easing: "cubic-bezier(.22,1,.36,1)",
      });
    });
    last.current = now;
  }, [ref, trigger, on]);
}
