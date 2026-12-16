import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { ExploreRegions } from "@/components/landing/explore-regions";
import { PropertyCard } from "@/components/property-card";
import { requireUser } from "@/lib/auth";
import { countByRegion, getProperties } from "@/lib/properties";
import { fitsMandate, recommend } from "@/lib/recommend";
import { ASSET_CLASSES, assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate } from "@/lib/types";

const ASSET_IMAGES: Record<string, string> = {
  industrial: "/images/properties/industrial-3.jpg",
  retail: "/images/properties/retail-1.jpg",
  offices: "/images/properties/office-1.jpg",
  hotels: "/images/properties/hotel-3.jpg",
  "mixed-use": "/images/properties/mixed-2.jpg",
  other: "/images/properties/education-1.jpg",
};

// Investor landing page: globe + regions, recommendations, asset classes.
export default async function InvestorHome() {
  const user = await requireUser(["investor"]);
  const m = user.mandate;
  const properties = getProperties();
  const counts = countByRegion();
  const recommended = m ? recommend(properties, m, 4) : [];

  return (
    <>
      <AppHeader user={user} />
      <main className="flex-1">
        <ExploreRegions counts={counts} mandateRegions={m?.regions ?? []}>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/50">
            {user.organisation}
          </p>
          <h1 className="mt-3 text-4xl leading-tight md:text-5xl">
            Welcome back, {user.name.split(" ")[0]}.
          </h1>
          <p className="mt-4 max-w-md text-white/65">
            {properties.length} investment opportunities across the Knight Frank
            international network.
          </p>
          {m && <MandateChips mandate={m} />}
        </ExploreRegions>

        {recommended.length > 0 && m && (
          <section className="mx-auto max-w-7xl px-6 pt-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl text-brand-navy">Recommended for you</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Matched to your mandate: {mandateSummary(m)}
                </p>
              </div>
              <Link
                href={`/portal?${new URLSearchParams({
                  region: m.regions.join(","),
                  asset: m.assetClasses.join(","),
                })}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:text-brand-red"
              >
                View all matches <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {recommended.map((p, i) => (
                <PropertyCard
                  key={p.id}
                  property={p}
                  locked={p.confidential}
                  fitsMandate={fitsMandate(p, m)}
                  priority={i < 2}
                />
              ))}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-7xl px-6 py-14">
          <h2 className="text-3xl text-brand-navy">Browse by asset class</h2>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            {ASSET_CLASSES.map((a) => {
              const count = properties.filter((p) => p.assetClass === a.id).length;
              return (
                <Link
                  key={a.id}
                  href={`/portal?asset=${a.id}`}
                  className="group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-lg bg-brand-navy p-4 text-white"
                >
                  <Image
                    src={ASSET_IMAGES[a.id]}
                    alt=""
                    fill
                    sizes="(min-width: 1280px) 16vw, (min-width: 768px) 33vw, 50vw"
                    className="object-cover opacity-70 transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-brand-navy via-brand-navy/40 to-transparent" />
                  <div className="relative">
                    <p className="font-heading text-lg leading-tight">{a.short}</p>
                    <p className="mt-1 text-xs text-white/70">{count} opportunities</p>
                  </div>
                </Link>
              );
            })}
          </div>
          <p className="mt-8 text-xs text-muted-foreground">
            All listings and photographs on this prototype are sample data. Photos are
            illustrative public-domain stock images and do not show the actual assets.
          </p>
        </section>
      </main>
    </>
  );
}

function symbol(currency: string) {
  return currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
}

function mandateSummary(m: Mandate) {
  return [
    ...m.regions.map(regionLabel),
    ...m.assetClasses.map((a) => assetClassLabel(a, true)),
    m.dealSizeMin != null && `${symbol(m.currency)}${m.dealSizeMin}–${m.dealSizeMax}m`,
    m.minYield != null && `yield ≥ ${m.minYield}%`,
    m.freeholdOnly && "freehold only",
  ]
    .filter(Boolean)
    .join(" · ");
}

function MandateChips({ mandate: m }: { mandate: Mandate }) {
  const chips = [
    ...m.regions.map(regionLabel),
    ...m.assetClasses.map((a) => assetClassLabel(a, true)),
    m.dealSizeMin != null && `${symbol(m.currency)}${m.dealSizeMin}–${m.dealSizeMax}m`,
    m.minYield != null && `Yield ≥ ${m.minYield}%`,
    m.freeholdOnly && "Freehold only",
  ].filter(Boolean) as string[];
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-white/50">Your mandate</span>
      {chips.map((c) => (
        <span key={c} className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-white/90">
          {c}
        </span>
      ))}
    </div>
  );
}
