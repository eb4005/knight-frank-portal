import type { Metadata } from "next";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { ShortlistView } from "@/components/shortlist/shortlist-view";
import { requireUser } from "@/lib/auth";
import { toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Shortlist | Knight Frank" };

// The investor's shortlist. The saved ids live in this browser's storage, so
// the server sends every listing this investor may see (confidential deals as
// teasers only) and the client keeps the saved ones.
export default async function ShortlistPage() {
  const user = await requireUser(["investor"]);
  const listings = toListings(
    getProperties().filter((p) => p.status !== "archived"),
    user,
    await getNdas(user),
  );
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "Shortlist" }]} />
      <main className="flex-1 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro eyebrow="Saved opportunities" title="Your shortlist">
            Save a deal with the heart on any card. Pick two to four to compare them side by side.
          </PageIntro>
          <div className="mt-10">
            <ShortlistView userId={user.id} listings={listings} />
          </div>
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
