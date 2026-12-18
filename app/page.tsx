import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { CountStrip } from "@/components/dashboard/count-strip";
import { MandateEditor } from "@/components/dashboard/mandate-editor";
import { RecentlyViewed, type RecentItem } from "@/components/dashboard/recently-viewed";
import { UpdatesList } from "@/components/dashboard/updates";
import { Reveal } from "@/components/reveal";
import { Panorama, type Market } from "@/components/landing/panorama";
import { ImmersiveListingCard } from "@/components/immersive-card";
import { requireUser } from "@/lib/auth";
import { formatYield, greeting } from "@/lib/format";
import { listingId, type Listing } from "@/lib/filters";
import { toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { mandateQuery } from "@/lib/recommend";
import { regionImage } from "@/lib/region-images";
import { assetClassLabel, REGIONS, regionLabel, type AssetClassId } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { getMeetings, meetingGroup } from "@/lib/meetings";
import { getUpdates } from "@/lib/updates";

// Investor Overview ("Panorama" design): greeting and mandate, the panoramic
// market directory with an asset-class menu, then recommendations (Immersive
// cards), asset classes and recently viewed.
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
  // "Mandate matches": only deals verified to meet every criterion (the same
  // test as the count and "View all"). Locked deals can't be verified before the
  // NDA, so they are never included or ranked on hidden figures. The score only
  // orders the eligible deals.
  const recommended = [...matches].sort((a, b) => b.match - a.match || (b.property.yield ?? 0) - (a.property.yield ?? 0)).slice(0, 4);

  // Per market and asset class, the deals this investor sees in the portal (locked teasers included).
  const markets: Market[] = REGIONS.map((r) => {
    const counts: Market["counts"] = {};
    for (const l of listings) {
      const region = l.locked ? l.teaser.region : l.property.region;
      const asset = l.locked ? l.teaser.assetClass : l.property.assetClass;
      if (region === r.id) counts[asset] = (counts[asset] ?? 0) + 1;
    }
    return { id: r.id, label: r.label, image: regionImage(r.id), counts };
  });

  const items: Record<string, RecentItem> = Object.fromEntries(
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
  // A proposal waiting for this investor's answer gets a link to My meetings.
  const meetings = await getMeetings(user.id);
  const awaitingMe = meetings.filter((x) => meetingGroup(x) === "awaiting-investor").length;
  const upcoming = meetings.filter((x) => meetingGroup(x) === "upcoming").length;
  const signedNdas = properties.filter((p) => p.confidential && Object.hasOwn(ndas, p.id)).length;
  const updates = await getUpdates(user, advisor?.name);
  const matchesHref = m ? mandateHref(m) : "/portal";

  return (
    <>
      <AppHeader user={user} />
      <main className="flex-1 bg-white">
        <Reveal>
        <div className="mx-auto max-w-[1440px] px-5 pt-8 md:px-8 md:pt-10 xl:px-12">
          {/* ── Greeting and mandate ── */}
          <div data-kf-reveal>
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">
            {user.organisation} · {todayLabel()}
          </p>
          <div className="mb-7 mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
            <div className="min-w-0">
              <h1 className="text-[32px] leading-[1.1] tracking-[-0.035em] text-ink md:text-[44px]">
                {greeting()}, {first}.
              </h1>
              {m && <Briefline mandate={m} />}
              <p className="mt-2 text-sm text-muted-foreground">
                {matches.length} {matches.length === 1 ? "opportunity matches" : "opportunities match"} your mandate
                {offMarket.length > 0 &&
                  `, plus ${offMarket.length} off-market ${offMarket.length === 1 ? "deal" : "deals"} in your sectors awaiting NDA`}
                .
              </p>
              {awaitingMe > 0 && advisor && (
                <Link href="/meetings" data-meeting-alert className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-crimson underline-offset-4 hover:underline">
                  {advisor.name.split(" ")[0]} proposed a new meeting time: please review <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              )}
            </div>
            <Link
              href={matchesHref}
              data-view-matches
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-md bg-crimson px-5 text-[15px] font-medium text-white transition-colors hover:bg-crimson-dark max-sm:h-10 max-sm:px-3.5 max-sm:text-sm"
            >
              View {matches.length} {matches.length === 1 ? "match" : "matches"} <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          </div>

          {/* ── Counts, then the panorama: global markets ── */}
          <div data-kf-reveal>
            <CountStrip userId={user.id} matches={matches.length} matchesHref={matchesHref} ndas={signedNdas} meetings={upcoming} />
          </div>
          <div data-kf-reveal>
            <Panorama markets={markets} initial={m?.regions[0] ?? "europe"} />
          </div>

        </div>

        {/* ── Mandate matches ── */}
        {m && (
          <section className="mx-auto max-w-[1440px] px-5 pt-14 md:px-8 xl:px-12">
            <SectionHead eyebrow="Matched to your mandate" title="Mandate matches">
              <Link href={matchesHref} className="border-b border-crimson pb-0.5 text-sm font-medium text-ink">
                View all matches
              </Link>
            </SectionHead>
            {recommended.length === 0 && (
              <p data-no-matches className="rounded-[6px] border border-line bg-[#faf9f6] px-5 py-6 text-sm text-muted-foreground">
                No open opportunity meets every part of your mandate right now. Edit your mandate above, or{" "}
                <Link href="/portal" className="font-medium text-crimson underline-offset-4 hover:underline">
                  browse all opportunities
                </Link>
                .
              </p>
            )}
            <div data-overview-recommendations className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
              {recommended.map((l, i) => (
                <div key={listingId(l)} data-kf-reveal className="flex min-w-0 flex-col [&>article]:flex-1">
                  <ImmersiveListingCard listing={l} priority={i < 2} userId={user.id} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Updates for you (only when there are some) ── */}
        {updates.length > 0 && (
          <section className="mx-auto max-w-[1440px] px-5 pt-14 md:px-8 xl:px-12">
            <SectionHead eyebrow="Recent activity" title="Updates for you" small />
            <div data-kf-reveal>
              <UpdatesList updates={updates} />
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
            <RecentlyViewed userId={user.id} items={items} />
          </div>
        </section>
        </Reveal>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

function todayLabel() {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date());
}

function symbol(currency: Mandate["currency"]) {
  return currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
}

/** The portal filtered to the whole mandate: the same deals counted as "matches". */
function mandateHref(m: Mandate) {
  return `/portal?${mandateQuery(m)}`;
}

/** The mandate in one line, separated by fine dividers, with "Edit". */
function Briefline({ mandate: m }: { mandate: Mandate }) {
  const parts = [
    m.regions.map(regionLabel).join(", ") || "All regions",
    m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") || "All asset classes",
    m.dealSizeMin != null || m.dealSizeMax != null ? `${symbol(m.currency)}${m.dealSizeMin ?? 0}–${m.dealSizeMax ?? "∞"}m` : null,
    m.minYield != null ? `≥ ${m.minYield.toFixed(1)}% yield` : null,
    m.freeholdOnly ? "Freehold only" : null,
  ].filter(Boolean);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-y-1.5 text-sm text-ink" data-briefline>
      <span className="sr-only">Your investment mandate: </span>
      {parts.map((p, i) => (
        <span key={i} className={i ? "border-l border-[#cccfc9] pl-3 ml-3" : ""}>
          {p}
        </span>
      ))}
      <span className="ml-4">
        <MandateEditor mandate={m} onLight />
      </span>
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
    <div data-kf-reveal className="mb-6 flex flex-wrap items-end justify-between gap-4">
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
