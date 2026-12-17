import { Download, FileSignature, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { type DocItem, ShortlistDocuments } from "@/components/documents/shortlist-documents";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { placeName } from "@/components/property-card";
import { requireUser } from "@/lib/auth";
import { getNdas } from "@/lib/nda";
import { getAllProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Documents | Knight Frank" };

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

// The investor's paperwork in one place: NDAs they have signed (with the IM each
// one unlocked), and the IMs for deals on their shortlist.
export default async function DocumentsPage() {
  const user = await requireUser(["investor"]);
  const ndas = await getNdas(user);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;

  const all = await getAllProperties();
  const signed = Object.entries(ndas)
    .map(([id, at]) => ({ p: all.find((p) => p.id === id), at }))
    .filter((x) => x.p && x.p.status !== "archived")
    .sort((a, b) => b.at.localeCompare(a.at));

  // Only public deals here: the shortlist lives in the browser, and a locked
  // deal's name must never reach it.
  const publicDocs: Record<string, DocItem> = Object.fromEntries(
    all
      .filter((p) => !p.confidential && p.status !== "archived")
      .map((p) => [p.id, { name: p.name, place: placeName(p), sample: p.isSample }]),
  );

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "Documents" }]} />
      <main className="flex-1 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro eyebrow="Your paperwork" title="Documents">
            Signed NDAs and Information Memoranda. In production these would come from Knight
            Frank&rsquo;s data room, with an audit trail of every download.
          </PageIntro>

          <section className="mt-12">
            <h2 className="text-2xl text-ink">Signed NDAs</h2>
            {signed.length ? (
              <ul className="mt-5 divide-y divide-line rounded-panel border border-line">
                {signed.map(({ p, at }) => (
                  <li key={p!.id} className="flex flex-wrap items-center gap-4 p-4 sm:px-5">
                    <FileSignature className="size-5 shrink-0 text-crimson" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/property/${p!.id}`} className="font-medium text-ink hover:text-crimson">
                        {p!.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {placeName(p!)} · NDA signed {date(at)}
                      </p>
                    </div>
                    <ImLink id={p!.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 rounded-panel border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
                No NDAs yet. Confidential deals show a lock; signing the NDA unlocks the details and the IM.
              </p>
            )}
          </section>

          <section className="mt-14">
            <h2 className="text-2xl text-ink">Information Memoranda for your favourites</h2>
            <div className="mt-5">
              <ShortlistDocuments userId={user.id} items={publicDocs} />
            </div>
          </section>
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

function ImLink({ id }: { id: string }) {
  return (
    <a
      href={`/property/${id}/im`}
      download
      className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition-colors hover:border-ink/40 hover:bg-warm-2"
    >
      <FileText className="size-4 text-crimson" /> IM (PDF) <Download className="size-3.5 text-muted-foreground" />
    </a>
  );
}
