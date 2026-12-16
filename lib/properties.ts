import "server-only";
import kfData from "@/data/kf-properties.json";
import sampleData from "@/data/sample-properties.json";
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

const properties = [...kfData, ...sampleData] as Property[];

/** All listings investors can see (archived ones are hidden). */
export function getProperties(): Property[] {
  return properties.filter((p) => p.status !== "archived");
}

export function getProperty(id: string): Property | undefined {
  return properties.find((p) => p.id === id);
}

/** Number of live opportunities per region, for the landing page. */
export function countByRegion(): Record<RegionId, number> {
  const counts = {} as Record<RegionId, number>;
  for (const p of getProperties()) counts[p.region] = (counts[p.region] ?? 0) + 1;
  return counts;
}
