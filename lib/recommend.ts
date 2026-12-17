import fxData from "@/data/fx.json";
import type { Mandate, Property } from "./types";

const fx = fxData.rates as Record<string, number>;

/** Which parts of an investor's mandate a property satisfies. */
export function mandateFit(p: Property, m: Mandate) {
  const toUsd = (millions: number) => millions * 1_000_000 * (fx[m.currency] ?? 1);
  return {
    region: m.regions.includes(p.region),
    assetClass: m.assetClasses.includes(p.assetClass),
    // Price on application: the deal size can't be confirmed, so it doesn't count as a fit.
    size:
      (m.dealSizeMin == null || (p.priceUsd != null && p.priceUsd >= toUsd(m.dealSizeMin))) &&
      (m.dealSizeMax == null || (p.priceUsd != null && p.priceUsd <= toUsd(m.dealSizeMax))),
    yield: m.minYield == null || (p.yield != null && p.yield >= m.minYield),
    tenure: !m.freeholdOnly || p.tenure === "freehold",
  };
}

/** The portal query for the whole mandate ("region=europe&asset=industrial&…"): the deals counted as matches. */
export function mandateQuery(m: Mandate) {
  const p = new URLSearchParams();
  if (m.regions.length) p.set("region", m.regions.join(","));
  if (m.assetClasses.length) p.set("asset", m.assetClasses.join(","));
  if (m.dealSizeMin != null) p.set("minPrice", String(m.dealSizeMin));
  if (m.dealSizeMax != null) p.set("maxPrice", String(m.dealSizeMax));
  if (m.minYield != null) p.set("minYield", String(m.minYield));
  if (m.freeholdOnly) p.set("tenure", "freehold");
  p.set("ccy", m.currency);
  return p.toString().replace(/%2C/g, ",");
}

/** True when a property meets every criterion in the mandate. */
export function fitsMandate(p: Property, m: Mandate) {
  return Object.values(mandateFit(p, m)).every(Boolean);
}

/** How much each part of the mandate counts towards the match score. */
const WEIGHTS = { region: 3, assetClass: 3, size: 2, yield: 2, tenure: 1 };

/**
 * Mandate score, 0–11. For a confidential deal the investor hasn't unlocked,
 * pass `teaserOnly` so the ranking uses only what the locked card shows.
 */
export function mandateScore(p: Property, m: Mandate, teaserOnly = false) {
  const fit = mandateFit(p, m);
  const keys = teaserOnly
    ? (["region", "assetClass"] as const)
    : (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]);
  return keys.reduce((s, k) => s + (fit[k] ? WEIGHTS[k] : 0), 0);
}

/**
 * Rank opportunities for an investor. A transparent weighted score: region and
 * asset class matter most, then deal size, yield and tenure. Ties go to the
 * higher yield. In production this would also use viewing history, saved
 * properties and downloaded IMs.
 */
export function recommend(properties: Property[], m: Mandate, limit = 4) {
  return properties
    .filter((p) => p.status === "active")
    .map((p) => ({ p, score: mandateScore(p, m) }))
    .filter(({ score }) => score >= 6) // must at least match region + asset class, or most criteria
    .sort((a, b) => b.score - a.score || (b.p.yield ?? 0) - (a.p.yield ?? 0))
    .slice(0, limit)
    .map(({ p }) => p);
}
