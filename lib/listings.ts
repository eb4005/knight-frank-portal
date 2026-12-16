import "server-only";
import fxData from "@/data/fx.json";
import type { FilterDefaults, Listing } from "./filters";
import { priceBand } from "./format";
import { canSeeDetails, type NdaRecord } from "./nda";
import { fitsMandate, mandateScore } from "./recommend";
import { ASSET_CLASS_IMAGE } from "./taxonomy";
import type { Currency, Property, User } from "./types";

const FX = fxData.rates as Record<Currency, number>;

/**
 * Turn properties into what a given user may see. This runs on the server, so
 * for an investor a confidential deal is reduced to a teaser (region, asset
 * class, price band) before anything is sent to the browser. Staff see all.
 * Deals the investor has signed an NDA for are passed through in full.
 */
export function toListings(properties: Property[], user: User, ndas: NdaRecord): Listing[] {
  const m = user.role === "investor" ? user.mandate : undefined;
  return properties.map((p): Listing => {
    const locked = !canSeeDetails(user, p, ndas);
    const match = m ? mandateScore(p, m, locked) : 0;
    if (!locked) return { locked: false, property: p, fits: m ? fitsMandate(p, m) : false, match };

    const band = p.price == null ? null : priceBand(p.price, p.currency);
    return {
      locked: true,
      match,
      teaser: {
        id: p.id,
        region: p.region,
        assetClass: p.assetClass,
        image: ASSET_CLASS_IMAGE[p.assetClass], // generic, so the photo gives nothing away
        priceGuide: band?.label ?? "On application",
        bandUsd: band && [band.low * FX[p.currency], band.high * FX[p.currency]],
        listedAt: p.listedAt,
      },
    };
  });
}

/**
 * Per-user filter defaults, shared by the portal and the AI assistant.
 * Investors start sorted by fit to their mandate, with prices in their mandate
 * currency. Staff start with the newest listings, in US dollars.
 */
export function filterDefaultsFor(user: User): FilterDefaults {
  return user.role === "investor" && user.mandate
    ? { sort: "match", ccy: user.mandate.currency }
    : { sort: "newest", ccy: "USD" };
}
