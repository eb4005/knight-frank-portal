import "server-only";
import { cache } from "react";
import kfData from "@/data/kf-properties.json";
import sampleData from "@/data/sample-properties.json";
import { getCatalogue } from "./catalogue";
import type { RegionId } from "./taxonomy";
import type { Property } from "./types";

// Data access for investment opportunities. Pages call these functions and never
// read the JSON files directly, so swapping the source (e.g. for a database) is a
// change in this one file.
//
// Two sources, one shape:
//  - data/kf-properties.json: real Knight Frank UK listings (Private Office
//    tracker, October 2024), built by scripts/import-kf-tracker.mjs.
//  - data/sample-properties.json: fictional listings for the other regions,
//    labelled "Sample data" in the UI (scripts/build-sample-data.mjs).
// On top of these, the admin's changes (lib/catalogue.ts): added properties
// and status / confidentiality edits.

const BASE = [...kfData, ...sampleData] as Property[];

/** Every listing, archived ones included (the admin's property list). Cached per request. */
export const getAllProperties = cache(async (): Promise<Property[]> => {
  const { added, overrides } = await getCatalogue();
  // Newly added listings first.
  return [...added, ...BASE].map((p) => (overrides[p.id] ? { ...p, ...overrides[p.id] } : p));
});

/** All listings investors can see (archived ones are hidden). */
export async function getProperties(): Promise<Property[]> {
  return (await getAllProperties()).filter((p) => p.status !== "archived");
}

export async function getProperty(id: string): Promise<Property | undefined> {
  return (await getAllProperties()).find((p) => p.id === id);
}

/** Is this id already used (by the data files or an added listing)? */
export async function idTaken(id: string) {
  return (await getAllProperties()).some((p) => p.id === id);
}

/** Number of live opportunities per region, for the landing page. */
export async function countByRegion(): Promise<Record<RegionId, number>> {
  const counts = {} as Record<RegionId, number>;
  for (const p of await getProperties()) counts[p.region] = (counts[p.region] ?? 0) + 1;
  return counts;
}
