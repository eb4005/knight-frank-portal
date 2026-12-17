"use client";

import { useRouter } from "next/navigation";
import { useCompare } from "@/components/portal/compare-tray";

/**
 * "Compare with favourites" on a property page: adds this property to the
 * comparison selection (the same one the Compare ticks use), then opens
 * Favourites, where it waits in the Compare dock to be compared with saved
 * deals. It does not save the property as a favourite.
 */
export function CompareWithFavourites({ propertyId, className }: { propertyId: string; className?: string }) {
  const { add } = useCompare();
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        add(propertyId);
        router.push("/favourites");
      }}
    >
      Compare with favourites
    </button>
  );
}
