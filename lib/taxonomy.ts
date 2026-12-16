// The fixed vocabularies used across the portal: regions and asset classes from the brief.
// Every filter, card, mandate and AI query uses these ids, so labels can change without breaking data.

export const REGIONS = [
  { id: "asia", label: "Asia" },
  { id: "australia", label: "Australia" },
  { id: "europe", label: "Europe" },
  { id: "uk", label: "UK" },
  { id: "usa", label: "USA" },
  { id: "africa", label: "Africa" },
  { id: "middle-east", label: "Middle East" },
  { id: "rest-of-world", label: "Rest of the World" },
] as const;

export type RegionId = (typeof REGIONS)[number]["id"];

export const ASSET_CLASSES = [
  { id: "industrial", label: "Industrial, Logistics & Data Centres", short: "Industrial & Logistics" },
  { id: "retail", label: "Retail: Units, Malls & Retail Parks", short: "Retail" },
  { id: "offices", label: "Offices", short: "Offices" },
  { id: "hotels", label: "Hotels", short: "Hotels" },
  { id: "mixed-use", label: "Mixed Use", short: "Mixed Use" },
  { id: "other", label: "Other: Care Homes, Education & Specialist", short: "Other" },
] as const;

export type AssetClassId = (typeof ASSET_CLASSES)[number]["id"];

export const regionLabel = (id: RegionId) =>
  REGIONS.find((r) => r.id === id)?.label ?? id;

export const assetClassLabel = (id: AssetClassId, short = false) => {
  const a = ASSET_CLASSES.find((c) => c.id === id);
  return a ? (short ? a.short : a.label) : id;
};
