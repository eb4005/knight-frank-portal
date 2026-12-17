import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { placeName } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { formatIncome, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperty } from "@/lib/properties";
import { fitsMandate } from "@/lib/recommend";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Property } from "@/lib/types";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Compare | Knight Frank" };

const MAX = 4;

// Side-by-side comparison of 2–4 deals, chosen on the shortlist (or, later, by
// the AI assistant). Built on the server from the dataset; confidential deals
// the investor hasn't signed an NDA for are left out, never shown.
export default async function ComparePage({ searchParams }: PageProps<"/compare">) {
  const user = await requireUser(["investor"]);
  const ndas = await getNdas(user);
  const raw = (await searchParams).ids;
  const ids = [...new Set((Array.isArray(raw) ? raw.join(",") : (raw ?? "")).split(",").filter(Boolean))];

  const found = (await Promise.all(ids.map(getProperty))).filter((p): p is Property => !!p && p.status !== "archived");
  const visible = found.filter((p) => canSeeDetails(user, p, ndas)).slice(0, MAX);
  const hidden = found.length - visible.length;
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const m = user.mandate;

  const rows: { label: string; value: (p: Property) => React.ReactNode }[] = [
    { label: "Location", value: (p) => `${placeName(p)} · ${regionLabel(p.region)}` },
    { label: "Asset class", value: (p) => `${assetClassLabel(p.assetClass, true)} · ${p.subType}` },
    { label: "Price", value: (p) => <Figure label={priceLabel(p)} value={formatPrice(p)} /> },
    {
      label: "Yield",
      value: (p) => (
        <Figure
          label={p.yield == null ? "" : p.yieldCalculated ? "Gross yield (calculated)" : "Net initial yield"}
          value={formatYieldOf(p)}
        />
      ),
    },
    { label: "Income", value: (p) => formatIncome(p) },
    { label: "Size", value: (p) => formatSize(p) ?? "Not stated" },
    {
      label: "Tenure",
      value: (p) =>
        p.tenure === "freehold"
          ? "Freehold"
          : `Leasehold${p.leaseYearsRemaining ? ` · ${p.leaseYearsRemaining} yrs left` : ""}`,
    },
    { label: "WAULT", value: (p) => (p.wault ? `${p.wault} years` : "Not stated") },
    ...(m ? [{ label: "Your mandate", value: (p: Property) => (fitsMandate(p, m) ? "Fits" : "Partial fit") }] : []),
    { label: "Source", value: (p) => (p.isSample ? "Sample data" : "KF Private Office tracker, Oct 2024") },
  ];

  return (
    <>
      <AppHeader user={user} />
      <PageBar
        crumbs={[{ href: "/", label: "Overview" }, { href: "/favourites", label: "Favourites" }, { label: "Compare" }]}
      />
      <main className="flex-1 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro
            eyebrow="Side by side"
            title="Compare opportunities"
            actions={
              <Button asChild variant="outline" className="px-4">
                <Link href="/favourites">Change selection</Link>
              </Button>
            }
          >
            Figures as published. Where a number was not published it says &ldquo;Not stated&rdquo;.
          </PageIntro>

          {hidden > 0 && (
            <p className="mt-6 rounded-lg bg-warm-2 px-4 py-3 text-sm text-muted-foreground">
              {hidden === 1 ? "One confidential deal is" : `${hidden} confidential deals are`} left out until
              you sign the NDA.
            </p>
          )}

          {visible.length < 2 ? (
            <div className="mt-10 rounded-panel border border-dashed border-border px-6 py-14 text-center">
              <h2 className="text-2xl text-ink">Pick at least two deals</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Tick two to four opportunities in your favourites, then choose Compare.
              </p>
              <Button asChild size="lg" className="mt-6 px-5">
                <Link href="/favourites">Go to favourites</Link>
              </Button>
            </div>
          ) : (
            <div className="mt-10 overflow-x-auto rounded-panel border border-line">
              <table className="w-full min-w-[720px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-40" />
                  {visible.map((p) => (
                    <col key={p.id} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="align-top">
                    <th scope="col" className="p-4">
                      <span className="sr-only">Property</span>
                    </th>
                    {visible.map((p) => (
                      <th key={p.id} scope="col" className="border-l border-line p-4 font-normal">
                        <Link href={`/property/${p.id}`} className="group block">
                          <span className="relative block h-40 overflow-hidden rounded-lg bg-warm">
                            <Image src={p.images[0]} alt="" fill sizes="25vw" className="object-cover" />
                          </span>
                          <span className="mt-3 block font-heading text-lg leading-snug text-ink group-hover:text-crimson">
                            {p.name}
                          </span>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className="border-t border-line align-top">
                      <th scope="row" className="bg-warm-2 p-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        {r.label}
                      </th>
                      {visible.map((p) => (
                        <td key={p.id} className="border-l border-line p-4 text-ink">
                          {r.value(p)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span className="block font-heading text-xl text-ink">{value}</span>
      {label && <span className="block text-xs text-muted-foreground">{label}</span>}
    </>
  );
}
