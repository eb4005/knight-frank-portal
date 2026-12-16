import { AppHeader } from "@/components/app-header";
import { Portal } from "@/components/portal/portal";
import { requireUser } from "@/lib/auth";
import type { FilterDefaults } from "@/lib/filters";
import { toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";

// The listings portal. The server decides what this user may see (confidential
// deals become locked teasers for investors); the browser does the filtering.
export default async function PortalPage() {
  const user = await requireUser();
  const mandate = user.role === "investor" ? user.mandate : undefined;
  const listings = toListings(getProperties(), user, await getNdas(user));

  // Investors start sorted by fit to their mandate, with price filters in their
  // mandate currency. Staff start with the newest listings, in US dollars.
  const defaults: FilterDefaults = mandate
    ? { sort: "match", ccy: mandate.currency }
    : { sort: "newest", ccy: "USD" };

  return (
    <>
      <AppHeader user={user} />
      <main className="flex flex-1 flex-col bg-brand-stone/60">
        <Portal listings={listings} defaults={defaults} mandate={mandate} />
      </main>
    </>
  );
}
