import type { Metadata } from "next";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { ShortlistView } from "@/components/shortlist/shortlist-view";
import { requireUser } from "@/lib/auth";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Favourites | Knight Frank" };

// The investor's favourites ("My shortlist"), in the Opportunities design. The
// saved ids live in this browser's storage, so the server sends every listing
// this investor may see (confidential deals as teasers only) and the client
// keeps the saved ones.
export default async function ShortlistPage() {
  const user = await requireUser(["investor"]);
  const listings = toListings(
    await getProperties(),
    user,
    await getNdas(user),
  );
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "Favourites" }]} />
      <main className="flex flex-1 flex-col bg-warm-2/60">
        <ShortlistView
          userId={user.id}
          listings={listings}
          defaults={filterDefaultsFor(user)}
          mandate={user.mandate}
        />
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
