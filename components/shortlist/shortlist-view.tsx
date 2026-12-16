"use client";

import { Check, Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ListingCard } from "@/components/property-card";
import { useShortlist } from "@/components/property/use-shortlist";
import { Button } from "@/components/ui/button";
import { type Listing, listingId } from "@/lib/filters";
import { cn } from "@/lib/utils";

const MAX_COMPARE = 4;

/** The saved listings, with a tick box under each to pick deals for comparison. */
export function ShortlistView({ userId, listings }: { userId: string; listings: Listing[] }) {
  const { ids } = useShortlist(userId);
  const [picked, setPicked] = useState<string[]>([]);
  // Keep the order the investor saved them in.
  const byId = new Map(listings.map((l) => [listingId(l), l]));
  const saved = ids.map((id) => byId.get(id)).filter((l): l is Listing => !!l);
  const chosen = picked.filter((id) => ids.includes(id)); // drop ticks on removed deals

  if (!saved.length) {
    return (
      <div className="flex flex-col items-center rounded-panel border border-dashed border-border px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-warm">
          <Heart className="size-5 text-crimson" />
        </span>
        <h2 className="mt-4 text-2xl text-ink">Nothing saved yet</h2>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          Tap the heart on any opportunity to keep it here.
        </p>
        <Button asChild size="lg" className="mt-6 px-5">
          <Link href="/portal">Browse opportunities</Link>
        </Button>
      </div>
    );
  }

  const toggle = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-MAX_COMPARE)));

  return (
    <>
      <div className="sticky top-[68px] z-20 -mx-2 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-white/95 px-4 py-3 backdrop-blur">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-ink">{saved.length}</span> saved ·{" "}
          {chosen.length ? `${chosen.length} selected to compare` : `select 2–${MAX_COMPARE} to compare`}
        </p>
        <Button asChild={chosen.length >= 2} disabled={chosen.length < 2} className="px-4">
          {chosen.length >= 2 ? (
            <Link href={`/compare?ids=${chosen.join(",")}`}>Compare selected ({chosen.length})</Link>
          ) : (
            <span>Compare selected</span>
          )}
        </Button>
      </div>

      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {saved.map((l, i) => {
          const id = listingId(l);
          const on = chosen.includes(id);
          return (
            <li key={id} className="flex flex-col gap-2">
              <ListingCard listing={l} priority={i < 4} userId={userId} />
              {l.locked ? (
                <p className="px-1 text-xs text-muted-foreground">Sign the NDA to compare this deal.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  aria-pressed={on}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                    on ? "border-crimson text-ink" : "border-line text-muted-foreground hover:border-ink/40",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded border",
                      on ? "border-crimson bg-crimson text-white" : "border-border",
                    )}
                  >
                    {on && <Check className="size-3" />}
                  </span>
                  Compare
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
