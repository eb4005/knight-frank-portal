import "server-only";
import { formatPrice, formatYield } from "./format";
import { toListings } from "./listings";
import { getNdas } from "./nda";
import { getProperties } from "./properties";
import { assetClassLabel, regionLabel } from "./taxonomy";
import type { User } from "./types";

/** One entry in the ⌘K search: a listing the user may open. */
export type SearchItem = {
  href: string;
  title: string;
  subtitle: string;
  /** Lower-case text the search matches against. */
  text: string;
};

/**
 * What the header search can find, built on the server for this user.
 * Confidential deals the investor hasn't unlocked appear only as
 * "Off-market opportunity" with region and asset class, exactly like the
 * locked card: their name, city and figures never reach the browser.
 */
export async function buildSearchIndex(user: User): Promise<SearchItem[]> {
  const listings = toListings(await getProperties(), user, await getNdas(user));
  return listings.map((l) => {
    if (l.locked) {
      const t = l.teaser;
      const subtitle = `${regionLabel(t.region)} · ${assetClassLabel(t.assetClass, true)} · NDA required`;
      return {
        href: `/property/${t.id}`,
        title: "Off-market opportunity",
        subtitle,
        text: `off-market confidential ${subtitle}`.toLowerCase(),
      };
    }
    const p = l.property;
    const figures = [formatPrice(p), p.yield != null && formatYield(p.yield)].filter(Boolean).join(" · ");
    return {
      href: `/property/${p.id}`,
      title: p.name,
      subtitle: `${p.city} · ${assetClassLabel(p.assetClass, true)} · ${figures}`,
      text: [p.name, p.city, p.country, regionLabel(p.region), assetClassLabel(p.assetClass, true), p.subType, p.tenants]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    };
  });
}
