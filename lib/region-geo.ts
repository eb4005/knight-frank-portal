import type { RegionId } from "./taxonomy";

/**
 * A representative point per region: where the map view's padlock marker for
 * locked deals sits. "Rest of the World" has no point (it isn't one place).
 * The UK is placed apart from Europe so the two markers don't overlap.
 */
export const REGION_POINTS: Partial<Record<RegionId, { lat: number; lng: number }>> = {
  uk: { lat: 54.5, lng: -3 },
  europe: { lat: 47, lng: 14 },
  "middle-east": { lat: 24, lng: 48 },
  africa: { lat: -1, lng: 22 },
  asia: { lat: 24, lng: 104 },
  australia: { lat: -25, lng: 134 },
  usa: { lat: 39, lng: -98 },
};
