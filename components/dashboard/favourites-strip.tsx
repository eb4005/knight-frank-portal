"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useShortlist } from "@/components/property/use-shortlist";
import type { RecentItem } from "./recently-viewed";

/** The investor's favourites (saved in this browser), newest first. */
export function FavouritesStrip({ userId, items }: { userId: string; items: Record<string, RecentItem> }) {
  const ids = useShortlist(userId).ids.filter((id) => items[id]).slice(-4).reverse();

  if (!ids.length) {
    return (
      <p className="flex items-center gap-2 rounded-panel border border-dashed border-border bg-white px-5 py-6 text-sm text-muted-foreground">
        <Heart aria-hidden className="size-4" /> Tap the heart on any opportunity to keep it in your favourites.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ids.map((id) => {
        const it = items[id];
        return (
          <li key={id}>
            <Link
              href={`/property/${id}`}
              className="flex items-center gap-3 rounded-panel border border-line bg-white p-2.5 pr-4 text-[13px] transition-colors hover:border-ink"
            >
              <span className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg bg-warm">
                <Image src={it.image} alt="" fill sizes="56px" className="object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{it.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{it.subtitle}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
