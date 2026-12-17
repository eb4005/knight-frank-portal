"use client";

import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useShortlist } from "./use-shortlist";

const PLAIN =
  "inline-flex h-9 items-center gap-2 text-[14px] font-medium text-ink transition-colors duration-150 hover:text-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

/** "Save" on the property page: adds the deal to the investor's favourites. `plain`: a text link with a heart. */
export function SaveButton({ userId, propertyId, plain = false }: { userId: string; propertyId: string; plain?: boolean }) {
  const { has, toggle } = useShortlist(userId);
  const saved = has(propertyId);
  if (plain) {
    return (
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => toggle(propertyId)}
        className={PLAIN}
      >
        <Heart aria-hidden className={cn("size-4 text-crimson", saved && "fill-crimson")} />
        {saved ? "Saved to favourites" : "Save"}
      </button>
    );
  }
  return (
    <Button variant="outline" size="lg" aria-pressed={saved} onClick={() => toggle(propertyId)} className="px-4">
      <Heart className={cn("size-4", saved && "fill-crimson text-crimson")} />
      {saved ? "Saved to favourites" : "Save"}
    </Button>
  );
}

/** The round heart on a card photo. Sits above the card's link, so it doesn't open the page. */
export function SaveHeart({ userId, propertyId, name }: { userId: string; propertyId: string; name: string }) {
  const { has, toggle } = useShortlist(userId);
  const saved = has(propertyId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from favourites` : `Save ${name} to favourites`}
      onClick={() => toggle(propertyId)}
      className="relative flex size-8 items-center justify-center rounded-full bg-white text-ink shadow-sm transition-transform hover:scale-105"
    >
      <Heart className={cn("size-4", saved && "fill-crimson text-crimson")} />
    </button>
  );
}
