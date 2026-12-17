import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { MandateEditor } from "@/components/dashboard/mandate-editor";
import { RecentlyViewed, type RecentItem } from "@/components/dashboard/recently-viewed";
import { ShortlistCount } from "@/components/dashboard/shortlist-count";
import { ExploreRegions } from "@/components/landing/explore-regions";
import type { RegionStat } from "@/components/landing/region-globe";
import { ListingCard } from "@/components/property-card";
import { requireUser } from "@/lib/auth";
import { formatYield } from "@/lib/format";
import { listingId, type Listing } from "@/lib/filters";
import { toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { recommend } from "@/lib/recommend";
import { assetClassLabel, REGIONS, regionLabel, type AssetClassId } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { findUserById } from "@/lib/users";

// Investor Overview: greeting and mandate, summary figures, the globe with the
// region list, recommendations, asset classes and recently viewed.
export default async function Overview() {
  const user = await requireUser(["investor"]);
  const m = user.mandate;
  const ndas = await getNdas(user);
  const properties = await getProperties();
  // Confidential deals are reduced to locked teasers on the server.
  const listings = toListings(properties, user, ndas);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;

  const inScope = (region: Property["region"], asset: AssetClassId) =>
    !!m && m.regions.includes(region) && m.assetClasses.includes(asset);
  const matches = listings.filter((l): l is Extract<Listing, { locked: false }> => !l.locked && l.fits);
  const offMarket = listings.filter((l) => l.locked && inScope(l.teaser.region, l.teaser.assetClass));
  // Average of published net initial yields only (calculated gross yields aren't comparable).
  const niys = matches.map((l) => l.property).filter((p) => p.yield != null && !p.yieldCalculated);
  const avgNiy = niys.length ? niys.reduce((s, p) => s + p.yield!, 0) / niys.length : null;
  const recommended = m ? toListings(recommend(properties, m, 4), user, ndas) : [];

  const stats: RegionStat[] = REGIONS.map((r) => {
    const here = listings.filter((l) => (l.locked ? l.teaser.region : l.property.region) === r.id);
    const ys = here.flatMap((l) => (!l.locked && l.property.yield != null && !l.property.yieldCalculated ? [l.property.yield] : []));
    return {
      id: r.id,
      label: r.label,
      count: here.length,
      avgYield: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null,
      inMandate: !!m?.regions.includes(r.id),
    };
  });

  const recent: Record<string, RecentItem> = Object.fromEntries(
    listings.map((l) =>
      l.locked
        ? [l.teaser.id, { title: "Off-market opportunity", subtitle: `${regionLabel(l.teaser.region)} · NDA required`, image: l.teaser.image }]
        : [
            l.property.id,
            {
              title: l.property.name,
              subtitle: [l.property.city, l.property.yield != null && formatYield(l.property.yield)].filter(Boolean).join(" · "),
              image: l.property.images[0],
            },
          ],
    ),
  );

  const first = user.name.split(" ")[0];
  const portalForMandate = m
    ? `/portal?${new URLSearchParams({ region: m.regions.join(","), asset: m.assetClasses.join(",") })}`
    : "/portal";

  return (
    <>
      <AppHeader user={user} />
      <main className="flex-1">
        {/* ── Hero: greeting, mandate, summary · globe and regions ── */}
        <section className="relative overflow-hidden bg-ink text-white">
          {/* Tower Bridge at night (CC0, Wikimedia Commons), 2400px so it stays sharp full-width */}
          <Image
            src="/images/backgrounds/tower-bridge-night.jpg"
            alt=""
            fill
            priority
            sizes="(max-width: 1024px) 1920px, 100vw"
            className="object-cover object-[60%_center]"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(90deg,rgba(24,26,24,0.94)_0%,rgba(24,26,24,0.78)_40%,rgba(24,26,24,0.66)_62%,rgba(24,26,24,0.88)_82%,rgba(24,26,24,0.92)_100%)] max-lg:bg-[rgba(24,26,24,0.84)]"
          />
          <div className="relative mx-auto grid max-w-[1440px] gap-10 px-5 py-12 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-14 xl:px-12">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/65">
                {user.organisation} · {todayLabel()}
              </p>
              <h1 className="mt-3.5 text-4xl leading-[1.02] md:text-[56px]">
                {greeting()}, {first}.
              </h1>
              <p className="mt-3 max-w-[460px] text-base text-white/80">
                {matches.length} {matches.length === 1 ? "opportunity matches" : "opportunities match"} your mandate
                {offMarket.length > 0 &&
                  `, plus ${offMarket.length} off-market ${offMarket.length === 1 ? "deal" : "deals"} in your sectors awaiting NDA`}
                .
              </p>

              {m && <MandatePanel mandate={m} />}

              <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
                <Stat value={matches.length} label="Mandate matches" />
                <Stat value={avgNiy == null ? "–" : formatYield(avgNiy)} label="Avg. NIY of matches" />
                <Stat value={<ShortlistCount userId={user.id} />} label="Shortlisted" />
                <Stat value={offMarket.length} label="NDA pending" />
              </dl>
            </div>
            <ExploreRegions stats={stats} initial={m?.regions[0] ?? null} />
          </div>
          <p className="relative mx-auto max-w-[1440px] px-5 pb-3 text-right text-[10px] text-white/45 md:px-8 xl:px-12">
            Image: Tower Bridge at night · Bert Seghers, Wikimedia Commons (CC0)
          </p>
        </section>

        {/* ── Recommended ── */}
        {recommended.length > 0 && (
          <section className="mx-auto max-w-[1440px] px-5 pt-14 md:px-8 xl:px-12">
            <SectionHead eyebrow="Matched to your mandate" title="Recommended opportunities">
              <Link href={portalForMandate} className="border-b border-crimson pb-0.5 text-sm font-medium text-ink">
                View all matches
              </Link>
            </SectionHead>
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
              {recommended.map((l, i) => (
                <ListingCard key={listingId(l)} listing={l} priority={i < 2} userId={user.id} />
              ))}
            </div>
          </section>
        )}

        {/* ── Asset classes: one large tile and four small ── */}
        <section className="mx-auto max-w-[1440px] px-5 py-14 md:px-8 xl:px-12">
          <SectionHead eyebrow="Browse" title="By asset class" />
          <AssetMosaic listings={listings} lead={m?.assetClasses[0]} />
        </section>

        {/* ── Recently viewed ── */}
        <section className="border-t border-line bg-warm-2">
          <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
            <SectionHead eyebrow="Pick up where you left off" title="Recently viewed" small />
            <RecentlyViewed userId={user.id} items={recent} />
          </div>
        </section>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function todayLabel() {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date());
}

function symbol(currency: Mandate["currency"]) {
  return currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
}

function MandatePanel({ mandate: m }: { mandate: Mandate }) {
  const size =
    m.dealSizeMin != null || m.dealSizeMax != null
      ? `${symbol(m.currency)}${m.dealSizeMin ?? 0}–${m.dealSizeMax ?? "∞"}m`
      : "Any";
  const cells = [
    { label: "Region", value: m.regions.map(regionLabel).join(", ") },
    { label: "Sector", value: m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") },
    { label: "Lot size", value: size },
    { label: m.freeholdOnly ? "Yield · tenure" : "Yield", value: `${m.minYield != null ? `≥ ${m.minYield.toFixed(1)}%` : "Any"}${m.freeholdOnly ? " · FH" : ""}` },
  ];
  return (
    <div className="mt-7 max-w-[540px] rounded-panel border border-white/20">
      <div className="flex items-center justify-between border-b border-white/20 px-4 py-3 text-xs text-white/70">
        <span className="uppercase tracking-[0.1em]">Your investment mandate</span>
        <MandateEditor mandate={m} />
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4">
        {cells.map((c) => (
          <div key={c.label} className="border-white/12 px-4 py-3.5 sm:border-r sm:last:border-0">
            <dt className="text-[10px] uppercase tracking-[0.1em] text-white/60">{c.label}</dt>
            <dd className="mt-1 font-heading text-lg leading-snug">{c.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1.5 text-xs text-white/70">{label}</dt>
      <dd className="font-heading text-3xl leading-none tabular-nums">{value}</dd>
    </div>
  );
}

function SectionHead({
  eyebrow,
  title,
  small,
  children,
}: {
  eyebrow: string;
  title: string;
  small?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</p>
        <h2 className={small ? "mt-2 text-2xl text-ink" : "mt-2 text-[32px] leading-tight text-ink"}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

/** Real Knight Frank photos where the tracker has a good one; stock otherwise. */
const TILE_IMAGE: Record<AssetClassId | "mixed-other", string> = {
  offices: "/images/kf/p04-1.jpg",
  industrial: "/images/properties/industrial-3.jpg",
  hotels: "/images/kf/p17-2.jpg",
  retail: "/images/kf/p14-1.jpg",
  "mixed-use": "/images/kf/p22-2.jpg",
  other: "/images/kf/p22-2.jpg",
  "mixed-other": "/images/kf/p22-2.jpg",
};

function AssetMosaic({ listings, lead }: { listings: Listing[]; lead?: AssetClassId }) {
  const count = (ids: AssetClassId[]) =>
    listings.filter((l) => ids.includes(l.locked ? l.teaser.assetClass : l.property.assetClass)).length;
  const tiles = [
    { key: "offices", ids: ["offices"], title: "Offices" },
    { key: "industrial", ids: ["industrial"], title: "Industrial & Logistics" },
    { key: "hotels", ids: ["hotels"], title: "Hotels" },
    { key: "retail", ids: ["retail"], title: "Retail" },
    { key: "mixed-other", ids: ["mixed-use", "other"], title: "Mixed use & other" },
  ] as { key: keyof typeof TILE_IMAGE; ids: AssetClassId[]; title: string }[];
  // The investor's main sector gets the large tile.
  const leadIndex = Math.max(0, tiles.findIndex((t) => lead && t.ids.includes(lead)));
  const ordered = [tiles[leadIndex], ...tiles.filter((_, i) => i !== leadIndex)];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr] lg:grid-rows-[220px_220px]">
      {ordered.map((t, i) => (
        <Link
          key={t.key}
          href={`/portal?asset=${t.ids.join(",")}`}
          className={`group relative flex min-h-[200px] items-end overflow-hidden rounded-panel bg-ink text-white ${i === 0 ? "sm:col-span-2 lg:col-span-1 lg:row-span-2" : ""}`}
        >
          <Image
            src={TILE_IMAGE[t.key]}
            alt=""
            fill
            sizes={i === 0 ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
            className="object-cover transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(0deg,rgba(20,22,20,0.85),rgba(20,22,20,0)_60%)]" />
          <div className="relative p-5">
            <h3 className="text-2xl">{t.title}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/80">
              {count(t.ids)} opportunities
              <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
