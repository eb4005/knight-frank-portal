import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { Portal } from "@/components/portal/portal";
import { requireUser } from "@/lib/auth";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { homeFor } from "@/lib/roles";

// The listings portal. The server decides what this user may see (confidential
// deals become locked teasers for investors); the browser does the filtering.
export default async function PortalPage() {
  const user = await requireUser();
  const mandate = user.role === "investor" ? user.mandate : undefined;
  const listings = toListings(await getProperties(), user, await getNdas(user));

  const defaults = filterDefaultsFor(user);

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: homeFor(user.role), label: "Overview" }, { label: "Opportunities" }]} />
      <main className="flex flex-1 flex-col bg-warm-2/60">
        <Portal
          listings={listings}
          defaults={defaults}
          mandate={mandate}
          userId={user.role === "investor" ? user.id : undefined}
        />
      </main>
      <AppFooter />
    </>
  );
}
