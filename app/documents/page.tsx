import type { Metadata } from "next";
import Image from "next/image";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { DocumentLibrary, type DocProperty, type DocTab } from "@/components/documents/document-library";
import { PageBar } from "@/components/page-bar";
import { placeName } from "@/components/property-card";
import { requireUser } from "@/lib/auth";
import { formatPrice, formatSize, formatYieldOf, priceLabel, shortDate } from "@/lib/format";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { regionImage } from "@/lib/region-images";
import type { Property } from "@/lib/types";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Documents | Knight Frank" };

const toDoc = (p: Property, signedAt?: string): DocProperty => ({
  id: p.id,
  name: p.name,
  place: placeName(p),
  image: p.images[0],
  figures: [
    [priceLabel(p), formatPrice(p)],
    ["Yield", formatYieldOf(p)],
    ["Size", formatSize(p) ?? "Not stated"],
  ],
  ...(signedAt ? { signedAt, signedLabel: shortDate(signedAt) } : {}),
});

// The investor's document library: NDAs they have signed and the IMs they can open.
export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const user = await requireUser(["investor"]);
  const [ndas, live, sp] = await Promise.all([getNdas(user), getProperties(), searchParams]);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const tab: DocTab = sp.tab === "ndas" || sp.tab === "ims" ? sp.tab : "all";

  const signed = live
    .filter((p) => p.confidential && Object.hasOwn(ndas, p.id))
    .map((p) => toDoc(p, ndas[p.id]))
    .sort((a, b) => b.signedAt!.localeCompare(a.signedAt!));

  // Only public deals here: the shortlist lives in the browser, and a locked
  // deal's name must never reach it.
  const publicDocs = Object.fromEntries(live.filter((p) => !p.confidential).map((p) => [p.id, toDoc(p)]));

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "Documents" }]} />
      <main className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto max-w-[1440px] px-5 pb-16 pt-8 md:px-8 xl:px-12">
          <div className="relative flex min-h-[180px] items-end overflow-hidden rounded-[6px] bg-ink">
            <Image
              src={regionImage(user.mandate?.regions[0] ?? "uk")}
              alt=""
              fill
              priority
              quality={90}
              sizes="(min-width: 1440px) 1344px, 100vw"
              className="object-cover object-[50%_45%]"
            />
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgba(20,22,20,0.82),rgba(20,22,20,0.5)_45%,rgba(20,22,20,0.05)_85%)]" />
            <div className="relative p-6 text-white md:px-9 md:py-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/85">Private client services / {user.name}</p>
              <h1 className="mt-2 text-[34px] leading-tight md:text-[40px]">Document library</h1>
              <p className="mt-1.5 text-[14px] text-white/90">Your signed agreements and Information Memoranda.</p>
            </div>
            <span className="absolute bottom-3 right-4 hidden text-[11px] text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.6)] md:block">
              Illustrative image
            </span>
          </div>
          <div className="mt-8">
            {/* The key makes links to ?tab= work while the page is already open. */}
            <DocumentLibrary key={tab} userId={user.id} signed={signed} publicDocs={publicDocs} initialTab={tab} />
          </div>
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
