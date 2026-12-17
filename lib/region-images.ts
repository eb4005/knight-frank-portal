import { REGIONS, type RegionId } from "./taxonomy";

/**
 * Overview panorama photos, matched to regions by name (as in the design
 * pack's regions.json), so the order of REGIONS never changes the mapping.
 * Illustrative AI-generated scenes: they do not show real or verified assets.
 */
const BY_NAME: Record<(typeof REGIONS)[number]["label"], string> = {
  Europe: "/images/capital-access/europe-frankfurt.jpg",
  UK: "/images/capital-access/uk-london.jpg",
  Asia: "/images/capital-access/asia-singapore.jpg",
  Australia: "/images/capital-access/australia-sydney.jpg",
  USA: "/images/capital-access/usa-new-york.jpg",
  Africa: "/images/capital-access/africa-cape-town.jpg",
  "Middle East": "/images/capital-access/middle-east-dubai.jpg",
  "Rest of the World": "/images/capital-access/rest-of-the-world-toronto.jpg",
};

export function regionImage(id: RegionId) {
  const label = REGIONS.find((r) => r.id === id)!.label;
  return BY_NAME[label];
}
