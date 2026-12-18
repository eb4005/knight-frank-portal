import { CompareWithFavourites } from "@/components/property/compare-with-favourites";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  ChevronDown,
  Download,
  FileText,
  KeyRound,
  Lock,
  MapPin,
  Maximize2,
  Minus,
  Percent,
  Phone,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { LocationMap } from "@/components/property/location-map";
import { RecordView } from "@/components/property/use-recent";
import { Reveal } from "@/components/reveal";
import { MoneyText, placeName } from "@/components/property-card";
import { EnquiryDialog } from "@/components/property/enquiry-dialog";
import { Gallery } from "@/components/property/gallery";
import { ShareButton } from "@/components/property/share-button";
import { StickySummary } from "@/components/property/sticky-summary";
import { NdaDialog } from "@/components/property/nda-dialog";
import { SaveButton } from "@/components/property/save-button";
import { getCurrentUser, requireUser } from "@/lib/auth";
import {
  formatIncome,
  formatMoney,
  formatPrice,
  formatSize,
  formatYieldOf,
  priceBand,
  priceLabel,
} from "@/lib/format";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperty } from "@/lib/properties";
import { mandateFit } from "@/lib/recommend";
import { ASSET_CLASS_IMAGE, assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property, User } from "@/lib/types";
import { homeFor } from "@/lib/roles";
import { findUserById } from "@/lib/users";
import { cn } from "@/lib/utils";
import type { EnquiryState } from "@/lib/enquiries";
import { sendEnquiry, signNda } from "./actions";

// The property page. Access is decided here on the server: an investor sees a
// confidential deal's details only after signing its NDA.

type Enquire = (prev: EnquiryState, form: FormData) => Promise<EnquiryState>;

export async function generateMetadata({ params }: PageProps<"/property/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = await getProperty(id);
  const user = await getCurrentUser();
  if (!p || !user) return {};
  const unlocked = canSeeDetails(user, p, await getNdas(user));
  // The tab title must not reveal a confidential deal either.
  return { title: `${unlocked ? p.name : "Off-market opportunity"} | Knight Frank` };
}

export default async function PropertyPage({ params, searchParams }: PageProps<"/property/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const justAdded = user.role === "admin" && (await searchParams).added === "1";
  const p = await getProperty(id);
  // Archived listings stay viewable for staff (to check before restoring).
  if (!p || (p.status === "archived" && user.role === "investor")) notFound();

  const ndas = await getNdas(user);
  const unlocked = canSeeDetails(user, p, ndas);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const enquire = sendEnquiry.bind(null, p.id);

  return (
    <>
      <AppHeader user={user} />
      <PageBar
        crumbs={[
          { href: homeFor(user.role), label: "Overview" },
          { href: "/portal", label: "Opportunities" },
          { href: `/portal?region=${p.region}`, label: regionLabel(p.region) },
          { href: `/portal?region=${p.region}&asset=${p.assetClass}`, label: assetClassLabel(p.assetClass, true) },
          // A locked deal's name stays hidden, here too.
          { label: unlocked ? p.name : "Off-market opportunity" },
        ]}
      />
      <main className="flex-1 bg-white">
        {user.role === "investor" && unlocked && <RecordView userId={user.id} propertyId={p.id} />}
        <Reveal className="mx-auto max-w-[1440px] px-5 pb-16 pt-6 md:px-8 xl:px-12">
          {justAdded && (
            <p role="status" className="mb-2 rounded-panel border border-crimson/30 bg-white px-5 py-3 text-sm text-ink">
              Published. This is the listing as investors see it
              {p.confidential ? " after signing the NDA (until then they see a locked card)" : ""}.{" "}
              <Link href="/staff/properties" className="underline underline-offset-4 hover:text-crimson">
                Manage properties
              </Link>
            </p>
          )}
          {p.status === "archived" && (
            <p role="status" className="mb-2 rounded-panel border border-line bg-warm-2 px-5 py-3 text-sm text-ink">
              Archived: hidden from investors. Restore it under Manage properties.
            </p>
          )}
          {unlocked ? (
            <FullDetail p={p} user={user} advisor={advisor} ndaSignedAt={ndas[p.id]} enquire={enquire} />
          ) : (
            <LockedDetail p={p} user={user} advisor={advisor} enquire={enquire} />
          )}
        </Reveal>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

// ─── Full details ────────────────────────────────────────────────────────────

function FullDetail({
  p,
  user,
  advisor,
  ndaSignedAt,
  enquire,
}: {
  p: Property;
  user: User;
  advisor: User | null;
  ndaSignedAt?: string;
  enquire: Enquire;
}) {
  const investor = user.role === "investor";
  const figures: { label: string; value: string; note?: string; emphasis?: boolean }[] = [
    {
      label: priceLabel(p),
      value: formatPrice(p),
      note:
        p.price == null
          ? "On application"
          : p.priceUsd != null && p.currency !== "USD"
            ? `≈ ${formatMoney(p.priceUsd, "USD")}`
            : undefined,
    },
    {
      label: p.incomeType === "noi" ? "Net operating income" : p.incomeType === "rent" ? "Rent p.a." : "Net income p.a.",
      value: formatIncome(p),
      note: p.strategy === "Development" ? "Development" : undefined,
    },
    {
      // Rent ÷ price is a gross yield; only a published figure is a net initial yield.
      label: p.yieldCalculated ? "Gross yield" : "Net initial yield",
      value: formatYieldOf(p),
      // No yield was published: say how this one was worked out.
      note: p.yieldCalculated ? "Calculated: rent ÷ price" : undefined,
      emphasis: true,
    },
    {
      label: p.sizeBasis ? `Size (${p.sizeBasis})` : "Size",
      value: formatSize(p) ?? (p.keys ? `${p.keys} keys` : "Not stated"),
      note: formatSize(p) && p.keys ? `${p.keys} keys` : undefined,
    },
    {
      label: "Tenure",
      value: p.tenure === "freehold" ? "Freehold" : "Leasehold",
      note: p.leaseYearsRemaining ? `${p.leaseYearsRemaining} years remaining` : undefined,
    },
    {
      label: p.wault ? "WAULT" : "Occupancy",
      value: p.wault ? `${p.wault} yrs` : p.occupancy ? `${p.occupancy}%` : "Not stated",
      note: p.wault && p.occupancy ? `${p.occupancy}% occupied` : undefined,
    },
  ];

  const details: [string, string | undefined][] = [
    ["Address", p.address],
    ["Asset class", assetClassLabel(p.assetClass)],
    ["Type", p.subType],
    ["Price per sq ft", p.pricePsf ? `£${p.pricePsf.toLocaleString("en-GB")}` : undefined],
    ["Strategy", p.strategy],
    ["Year built", p.yearBuilt?.toString()],
    ["Keys", p.keys?.toString()],
    ["Occupancy", p.occupancy ? `${p.occupancy}%` : undefined],
    ["WAULT", p.wault ? `${p.wault} years` : undefined],
    ["Tenants", p.tenants],
    p.addedBy
      ? ["Source", `Added by ${p.addedBy.name}, ${longDate(p.addedBy.at)}${p.addedBy.document ? `, from ${p.addedBy.document}` : ""}`]
      : p.source
      ? ["Source", `KF Private Office tracker, Oct 2024, p. ${p.source.page}${p.source.alsoOnPage ? ` and ${p.source.alsoOnPage}` : ""}`]
      : ["Listed", longDate(p.listedAt)],
  ];

  const facts = [
    { icon: Maximize2, value: formatSize(p) ?? (p.keys ? `${p.keys} keys` : null), label: p.sizeBasis ?? "Size" },
    { icon: Percent, value: p.yield != null ? formatYieldOf(p) : null, label: p.yieldCalculated ? "Gross yield" : "NIY" },
    { icon: KeyRound, value: p.tenure === "freehold" ? "Freehold" : "Leasehold", label: "Tenure" },
    { icon: CalendarClock, value: p.wault ? `${p.wault} yrs` : null, label: "WAULT" },
  ].filter((f) => f.value);
  const tags = [
    p.knightFrankSale && "Knight Frank sale",
    p.status === "under-offer" && "Under offer",
    p.confidential && (ndaSignedAt ? `Confidential · NDA signed ${shortDate(ndaSignedAt)}` : "Confidential"),
  ].filter((t): t is string => !!t);
  const images = p.images.length ? p.images : [ASSET_CLASS_IMAGE[p.assetClass]];
  const shownDetails = details.filter((d): d is [string, string] => Boolean(d[1]));

  return (
    <>
      <StickySummary title={p.name} price={formatPrice(p)}>
        {investor && <EnquiryDialog action={enquire} propertyName={p.name} advisorName={advisor?.name} variant="compact" meeting={advisor ? { advisorName: advisor.name, propertyId: p.id } : undefined} />}
      </StickySummary>

      {/* ── Photos (left) · title, price, facts and the advisor (right) ── */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_428px] xl:gap-10">
        {/* The photos stay in view while the details beside them scroll (wide screens) */}
        <div className="lg:sticky lg:top-[148px] lg:self-start">
          <Gallery images={images} name={p.name} sample={p.isSample} caption={p.imageCaption} />
        </div>

        <div className="space-y-6">
          <header data-detail-top className="kf-prop-rise">
            <p className="text-[11.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {placeName(p)} · {regionLabel(p.region)}
            </p>
            <h1 className="mt-2.5 text-[30px] leading-[1.12] tracking-[-0.01em] text-ink md:text-[36px]">{p.name}</h1>

            <div className="mt-6 border-t border-[#e4e1da] pt-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555b58]">{priceLabel(p)}</p>
              <p className="mt-1 font-heading text-[32px] leading-tight tabular-nums text-[#103b2e]">
                <MoneyText value={formatPrice(p)} />
              </p>
              {figures[0].note && <p className="mt-0.5 text-xs text-muted-foreground">{figures[0].note}</p>}
            </div>

            <p className="mt-6 text-[16px] font-medium leading-snug text-ink">
              {p.subType} {p.strategy ? `· ${p.strategy} ` : ""}investment in {placeName(p)}
            </p>
            <p className="mt-2.5 text-[15.5px] leading-[1.65] text-muted-foreground">{p.summary}</p>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 border-y border-[#e4e1da] py-1.5">
              {investor && <SaveButton userId={user.id} propertyId={p.id} plain />}
              <ShareButton />
              <a
                href={`/property/${p.id}/im`}
                download
                className="inline-flex h-9 items-center gap-2 text-[14px] font-medium text-ink transition-colors duration-150 hover:text-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson"
              >
                <Download aria-hidden className="size-4 text-crimson" /> Download IM
              </a>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              Property ref: {p.id.toUpperCase()}
              {tags.length > 0 && <> · {tags.join(" · ")}</>}
            </p>

            {facts.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-3 text-[15px] text-ink" aria-label="Key facts">
                {facts.map((f) => (
                  <li key={f.label} className="flex items-start gap-2">
                    <f.icon aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
                    <span>
                      <span className="block font-medium tabular-nums text-[#103b2e]">{f.value}</span>
                      <span className="block text-xs text-muted-foreground">{f.label}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </header>

          {investor && user.mandate && <MandateFit p={p} m={user.mandate} />}
          {investor ? (
            <AdvisorCard advisor={advisor}>
              <EnquiryDialog action={enquire} propertyName={p.name} advisorName={advisor?.name} meeting={advisor ? { advisorName: advisor.name, propertyId: p.id } : undefined} />
            </AdvisorCard>
          ) : (
            <div className="rounded-panel border border-line bg-warm-2 p-5 text-sm text-muted-foreground">
              <p className="font-medium text-ink">Staff view</p>
              <p className="mt-1">
                You see every detail, including confidential deals. Investor actions
                (save, NDA, enquiry) are hidden.
              </p>
            </div>
          )}
          <DocumentsCard id={p.id} />
        </div>
      </div>

      {/* ── Key figures ── */}
      <dl
        className="mt-12 grid grid-cols-2 gap-y-6 rounded-[6px] border border-[#e4e1da] bg-[#faf9f6] py-6 sm:grid-cols-3 md:py-7 lg:grid-cols-6"
        data-key-figures
      >
        {figures.map((f) => (
          <div
            key={f.label}
            data-kf-reveal
            // Thin dividers between the figures on the same row (2, 3 or 6 per row).
            className="border-l border-[#e1e4df] px-4 text-center max-sm:[&:nth-child(2n+1)]:border-l-0 sm:max-lg:[&:nth-child(3n+1)]:border-l-0 lg:first:border-l-0"
          >
            <dt className="text-[10.5px] font-medium uppercase tracking-[0.11em] text-[#555b58]">{f.label}</dt>
            <dd className={cn("mt-2 whitespace-nowrap font-heading text-[24px] leading-tight tabular-nums text-[#103b2e] md:text-[26px]", f.emphasis && "font-medium")}>
              <MoneyText value={f.value} />
            </dd>
            {f.note && <dd className="mt-1 text-[11.5px] text-muted-foreground">{f.note}</dd>}
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <OutlineLink href={`/property/${p.id}/im`} download primary>
          Information Memorandum
        </OutlineLink>
        <OutlineLink href="#location">Location map</OutlineLink>
        {investor && <CompareWithFavourites propertyId={p.id} className={OUTLINE} />}
      </div>

      {/* ── About the investment (full-width grey band): only when there is more than the summary above ── */}
      {p.description && (
        <section data-kf-reveal className="mx-auto mt-14 max-w-[1000px] rounded-[6px] border border-[#ece9e2] bg-[#faf9f6] px-6 py-10 md:px-14 md:py-12">
          <div className="mx-auto max-w-[720px]">
            <h2 className="text-[26px] leading-tight text-ink md:text-[28px]">A little more about the investment</h2>
            <p className="mt-5 text-[15.5px] leading-[1.65] text-ink/85">{p.description}</p>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-[850px]">
        {p.highlights.length > 0 && (
          <section className="mt-14">
            <h2 data-kf-reveal className="text-[26px] leading-tight text-ink md:text-[28px]">Key investment highlights</h2>
            <ul className="mt-5 grid gap-x-10 border-t border-[#ece9e2] sm:grid-cols-2">
              {p.highlights.map((h) => (
                <li key={h} data-kf-reveal className="flex gap-3 border-b border-[#ece9e2] py-3.5 text-[15px] leading-[1.55] text-ink">
                  <Check aria-hidden strokeWidth={2.25} className="mt-1 size-3.5 shrink-0 text-crimson" />
                  {h}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-14">
          <h2 className="text-[26px] leading-tight text-ink md:text-[28px]">Additional information</h2>
          <details className="kf-prop-details group mt-4 border-y border-[#e4e1da]">
            <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[17px] font-medium text-ink transition-colors duration-150 hover:text-crimson [&::-webkit-details-marker]:hidden">
              Property details
              <ChevronDown aria-hidden strokeWidth={1.75} className="size-[18px] text-crimson transition-transform duration-[250ms] group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <dl className="grid gap-x-10 pb-6 sm:grid-cols-2">
              {shownDetails.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-[#ece9e2] py-3 text-[13.5px]">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium text-foreground/90">{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>
      </div>

      {/* ── Location: a full-width colour map ── */}
      <section id="location" className="mt-14 scroll-mt-40">
        <h2 className="sr-only">Location</h2>
        <MapBlock p={p} />
      </section>

      <p className="mx-auto mt-12 max-w-[850px] text-xs leading-relaxed text-muted-foreground">
        {p.addedBy ? (
          <>
            Added by {p.addedBy.name} on {longDate(p.addedBy.at)} through the admin&rsquo;s
            &ldquo;Add property&rdquo; form{p.addedBy.document ? `, from ${p.addedBy.document}` : ""}:
            figures as entered and reviewed by Knight Frank staff. The photo is a
            library image and does not show the asset.
          </>
        ) : p.isSample ? (
          <>
            An illustrative opportunity created for the prototype. Photos are illustrative
            stock images and do not show the asset.
          </>
        ) : (
          <>
            Source: Knight Frank Private Office, Commercial Opportunity Tracker, October 2024
            (page {p.source?.page}). Figures are shown as published; anything not published is
            marked &ldquo;Not stated&rdquo;{p.yieldCalculated && ", and the yield is calculated as rent ÷ price"}.
            Photo from the same document.
          </>
        )}
      </p>
    </>
  );
}

const BTN =
  "inline-flex h-10 min-w-[190px] items-center justify-center rounded-[5px] border px-5 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";
/** Secondary actions: quiet outline. The memorandum is the primary one, in Knight Frank red. */
const OUTLINE = `${BTN} border-[#c9cfc9] bg-white text-ink hover:border-ink`;
const PRIMARY = `${BTN} border-crimson bg-crimson text-white hover:border-crimson-dark hover:bg-crimson-dark`;

function OutlineLink({
  href,
  download,
  primary,
  children,
}: {
  href: string;
  download?: boolean;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a href={href} download={download} className={primary ? PRIMARY : OUTLINE}>
      {children}
    </a>
  );
}

function MapBlock({ p }: { p: Property }) {
  return (
    <div>
      <div className="overflow-hidden border border-line">
        <LocationMap
          lat={p.lat}
          lng={p.lng}
          label={placeName(p)}
          precision={p.isSample ? "sample" : (p.locationPrecision ?? "town")}
          className="h-[340px] md:h-[440px]"
        />
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden className="size-3.5 text-crimson" /> {locationNote(p)}
        </span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=14/${p.lat}/${p.lng}`}
          target="_blank"
          rel="noreferrer"
          className="text-crimson underline-offset-4 hover:underline"
        >
          Open larger map ↗
        </a>
      </p>
    </div>
  );
}

/** How exact the pin is, so nobody mistakes a town-centre pin for the building. */
function locationNote(p: Property) {
  if (p.isSample) return `${placeName(p)}: approximate location`;
  if (p.locationPrecision === "postcode") return `${p.address ?? placeName(p)} (postcode location)`;
  if (p.locationPrecision === "street") return `${p.address ?? placeName(p)}: approximate location`;
  return `${placeName(p)}: town location only, exact address not published`;
}

/** Which parts of the investor's mandate this deal meets. */
function MandateFit({ p, m }: { p: Property; m: Mandate }) {
  const fit = mandateFit(p, m);
  const sym = m.currency === "EUR" ? "€" : m.currency === "GBP" ? "£" : "$";
  const rows = [
    { label: m.regions.map(regionLabel).join(" or "), ok: fit.region, show: true },
    { label: m.assetClasses.map((a) => assetClassLabel(a, true)).join(" or "), ok: fit.assetClass, show: true },
    {
      label: `Deal size ${sym}${m.dealSizeMin ?? 0}–${m.dealSizeMax ?? "∞"}m`,
      ok: fit.size,
      show: m.dealSizeMin != null || m.dealSizeMax != null,
    },
    { label: `Yield ≥ ${m.minYield}%`, ok: fit.yield, show: m.minYield != null },
    { label: "Freehold only", ok: fit.tenure, show: !!m.freeholdOnly },
  ].filter((r) => r.show);
  const met = rows.filter((r) => r.ok).length;
  return (
    <div className="rounded-[6px] border border-[#dde5de] bg-[#f5f8f5] px-5 py-4">
      <div className="flex items-center justify-between gap-3 border-b border-[#dde5de] pb-3">
        <h2 className="font-heading text-[17px] text-[#17382e]">Your mandate</h2>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
            met === rows.length ? "bg-[#103b2e] text-white" : "border border-[#c9d3cb] text-muted-foreground",
          )}
        >
          {met === rows.length ? "Full match" : `${met} of ${rows.length} criteria`}
        </span>
      </div>
      <ul className="mt-1 text-[13.5px]">
        {rows.map((r) => (
          <li
            key={r.label}
            className={cn(
              "flex items-center justify-between gap-3 border-b border-[#e6ece7] py-2 last:border-b-0",
              r.ok ? "text-ink" : "text-muted-foreground",
            )}
          >
            <span>{r.label}</span>
            {r.ok ? (
              <Check aria-label="Met" strokeWidth={2.25} className="size-4 shrink-0 text-[#103b2e]" />
            ) : (
              <Minus aria-label="Not met" className="size-4 shrink-0 text-muted-foreground/60" />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdvisorCard({ advisor, children }: { advisor: User | null; children: React.ReactNode }) {
  const initials = advisor?.name.split(" ").map((n) => n[0]).join("") ?? "KF";
  return (
    <div className="rounded-[6px] border border-line bg-white p-6 text-ink">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        Your Knight Frank advisor
      </p>
      <div className="mt-4 flex items-center gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#f5f8f5] font-heading text-[17px] tracking-wide text-[#103b2e] ring-1 ring-[#dde5de]">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="font-heading text-[19px] leading-tight">{advisor?.name ?? "Capital Markets team"}</p>
          {advisor?.title && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{advisor.title}</p>}
        </div>
      </div>
      {advisor?.phone && (
        <p className="mt-4 flex items-center gap-2.5 border-t border-line pt-4 text-[13.5px] tabular-nums text-ink">
          <Phone aria-hidden className="size-3.5 text-muted-foreground" /> {advisor.phone}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function DocumentsCard({ id }: { id: string }) {
  return (
    <div className="rounded-[6px] border border-[#e4e1da] bg-white px-5 py-4">
      <h2 className="border-b border-[#ece9e2] pb-3 font-heading text-[17px] text-[#17382e]">Documents</h2>
      <a
        href={`/property/${id}/im`}
        download
        className="group mt-3 flex items-center gap-3 rounded-[5px] border border-[#e4e1da] px-3.5 py-3 transition-colors duration-150 hover:border-[#c9cfc9] hover:bg-[#faf9f6]"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[5px] bg-[#faf9f6] ring-1 ring-[#ece9e2]">
          <FileText aria-hidden className="size-[18px] text-crimson" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-medium text-ink">Information Memorandum</span>
          <span className="block text-xs text-muted-foreground">PDF</span>
        </span>
        <Download aria-hidden className="size-4 text-muted-foreground transition-colors duration-150 group-hover:text-crimson" />
      </a>
    </div>
  );
}

// ─── Locked (confidential, no NDA yet) ──────────────────────────────────────

function LockedDetail({
  p,
  user,
  advisor,
  enquire,
}: {
  p: Property;
  user: User;
  advisor: User | null;
  enquire: Enquire;
}) {
  // Only what the locked card shows: region, asset class, a wide price band.
  const guide = p.price == null ? "On application" : priceBand(p.price, p.currency).label;
  const sign = signNda.bind(null, p.id);
  return (
    <>
      <header className="kf-prop-rise mt-5">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          {regionLabel(p.region)} · {assetClassLabel(p.assetClass, true)}
        </p>
        <h1 className="mt-2.5 text-[30px] leading-[1.12] tracking-[-0.01em] text-ink md:text-[36px]">
          Off-market opportunity
        </h1>
        <div className="mt-3 flex gap-2 text-xs">
          <Tag dark>
            <Lock className="size-3 text-crimson" /> Confidential
          </Tag>
        </div>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <div className="kf-prop-fade relative flex h-72 items-center justify-center overflow-hidden rounded-[6px] bg-ink sm:h-96">
            <Image
              src={ASSET_CLASS_IMAGE[p.assetClass]}
              alt=""
              fill
              priority
              sizes="66vw"
              className="scale-110 object-cover opacity-35 blur-lg"
            />
            <div className="relative flex flex-col items-center gap-3 text-center text-white">
              <span className="flex size-14 items-center justify-center rounded-full bg-white shadow-lg">
                <Lock className="size-6 text-crimson" />
              </span>
              <p className="max-w-xs text-sm text-white/80">
                Details are shared only with investors who have signed the NDA.
              </p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-3 divide-x divide-[#e1e4df] rounded-[6px] border border-[#e4e1da] bg-[#faf9f6]">
            <LockedFigure label="Price guide" value={guide} />
            <LockedFigure label="Region" value={regionLabel(p.region)} />
            <LockedFigure label="Asset class" value={assetClassLabel(p.assetClass, true)} />
          </dl>

          <h2 className="mt-10 text-[26px] leading-tight text-ink">What you receive after signing</h2>
          <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {[
              "Name, address and location map",
              "Asking price, net income and yield",
              "Tenancy, lease terms and occupancy",
              "Information Memorandum (PDF)",
            ].map((x) => (
              <li key={x} className="flex gap-3 rounded-[6px] border border-[#ece9e2] bg-[#faf9f6] p-4">
                <Check strokeWidth={2.25} className="mt-0.5 size-4 shrink-0 text-[#103b2e]" /> {x}
              </li>
            ))}
          </ul>
        </div>

        {user.role === "investor" && (
          <aside className="space-y-5 lg:sticky lg:top-[92px] lg:self-start">
            <div className="rounded-[6px] border border-[#e4e1da] bg-white p-6">
              <h2 className="font-heading text-[20px] leading-tight text-ink">Sign the NDA to unlock</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                This asset is being sold off-market. The vendor asks every investor to
                sign a non-disclosure agreement before seeing the details.
              </p>
              <div className="mt-5">
                <NdaDialog action={sign} investorName={user.name} organisation={user.organisation} />
              </div>
            </div>
            <AdvisorCard advisor={advisor}>
              <EnquiryDialog
                action={enquire}
                propertyName="this off-market opportunity"
                advisorName={advisor?.name}
                variant="primary"
                meeting={advisor ? { advisorName: advisor.name } : undefined}
              />
            </AdvisorCard>
          </aside>
        )}
      </div>
    </>
  );
}

function LockedFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 sm:p-5">
      <dt className="text-[10.5px] font-medium uppercase tracking-[0.11em] text-[#555b58]">{label}</dt>
      <dd className="mt-1.5 font-heading text-lg text-[#103b2e] sm:text-[22px]">
        <MoneyText value={value} />
      </dd>
    </div>
  );
}

// ─── Small pieces ────────────────────────────────────────────────────────────

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Tag({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium",
        dark ? "bg-ink text-white" : "bg-warm-2 text-ink",
      )}
    >
      {children}
    </span>
  );
}
