"use client";

import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useShortlist } from "./use-shortlist";

/** "Save" on the property page: adds the deal to the investor's shortlist. */
export function SaveButton({ userId, propertyId }: { userId: string; propertyId: string }) {
  const { has, toggle } = useShortlist(userId);
  const saved = has(propertyId);
  return (
    <Button variant="outline" size="lg" aria-pressed={saved} onClick={() => toggle(propertyId)} className="px-4">
      <Heart className={cn("size-4", saved && "fill-crimson text-crimson")} />
      {saved ? "Shortlisted" : "Save"}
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
      aria-label={saved ? `Remove ${name} from shortlist` : `Save ${name} to shortlist`}
      onClick={() => toggle(propertyId)}
      className="relative flex size-8 items-center justify-center rounded-full bg-white text-ink shadow-sm transition-transform hover:scale-105"
    >
      <Heart className={cn("size-4", saved && "fill-crimson text-crimson")} />
    </button>
  );
}
