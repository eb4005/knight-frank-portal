import Link from "next/link";
import {
  Check,
  Download,
  FileText,
  Lock,
  LockOpen,
  MapPin,
  Minus,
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
import { MoneyText, placeName } from "@/components/property-card";
import { EnquiryDialog } from "@/components/property/enquiry-dialog";
import { NdaDialog } from "@/components/property/nda-dialog";
import { SaveButton } from "@/components/property/save-button";
import { Button } from "@/components/ui/button";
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
import { type EnquiryState, sendEnquiry, signNda } from "./actions";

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
        <div className="mx-auto max-w-[1440px] px-5 pb-16 pt-6 md:px-8 xl:px-12">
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
        </div>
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

  return (
    <>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            {placeName(p)} · {regionLabel(p.region)}
          </p>
          <h1 className="mt-2 text-3xl text-ink md:text-[2.6rem] md:leading-tight">{p.name}</h1>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Tag>{p.subType}</Tag>
            {p.strategy && <Tag>{p.strategy}</Tag>}
            {p.knightFrankSale && <Tag>Knight Frank sale</Tag>}
            {p.status === "under-offer" && <Tag dark>Under offer</Tag>}
            {p.confidential && (
              <Tag dark>
                <LockOpen className="size-3" />
                {ndaSignedAt ? `Confidential · NDA signed ${shortDate(ndaSignedAt)}` : "Confidential"}
              </Tag>
            )}
            {p.isSample && <Tag>Sample data</Tag>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {investor && <SaveButton userId={user.id} propertyId={p.id} />}
          <Button variant="outline" size="lg" className="px-4" asChild>
            <a href={`/property/${p.id}/im`} download>
              <Download className="size-4" /> Download IM
            </a>
          </Button>
        </div>
      </header>

      <Gallery images={p.images} name={p.name} sample={p.isSample} caption={p.imageCaption} />

      <dl className="mt-8 grid grid-cols-2 rounded-panel border border-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
        {figures.map((f) => (
          <div key={f.label} className="p-4 sm:p-5">
            <dt className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {f.label}
            </dt>
            <dd
              className={cn(
                "mt-1 whitespace-nowrap font-heading text-2xl tabular-nums text-ink",
                f.emphasis && "font-medium",
              )}
            >
              <MoneyText value={f.value} />
            </dd>
            {f.note && <dd className="mt-0.5 text-xs text-muted-foreground">{f.note}</dd>}
          </div>
        ))}
      </dl>

      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-12">
          <Section title="Investment summary">
            <p className="text-lg leading-relaxed text-foreground/90">{p.summary}</p>
            {p.description && (
              <p className="mt-4 leading-relaxed text-muted-foreground">{p.description}</p>
            )}
          </Section>

          {p.highlights.length > 0 && (
            <Section title="Key investment highlights">
              <ul className="grid gap-3 sm:grid-cols-2">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-3 rounded-lg bg-warm-2 p-4 text-sm leading-snug">
                    <Check className="mt-0.5 size-4 shrink-0 text-ink" />
                    {h}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Property details">
            <dl className="grid gap-x-8 sm:grid-cols-2">
              {details
                .filter((d): d is [string, string] => Boolean(d[1]))
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b py-2.5 text-sm">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium text-foreground/90">{v}</dd>
                  </div>
                ))}
            </dl>
          </Section>

          <Section title="Location">
            <MapBlock p={p} />
          </Section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-[92px] lg:self-start">
          {investor && user.mandate && <MandateFit p={p} m={user.mandate} />}
          {investor ? (
            <AdvisorCard advisor={advisor}>
              <EnquiryDialog action={enquire} propertyName={p.name} advisorName={advisor?.name} />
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
        </aside>
      </div>

      <p className="mt-14 max-w-3xl text-xs leading-relaxed text-muted-foreground">
        {p.addedBy ? (
          <>
            Added through the admin&rsquo;s &ldquo;Add property&rdquo; form: figures as entered and
            reviewed by Knight Frank staff. Shown as sample data in the prototype; the photo is a
            library image and does not show the asset.
          </>
        ) : p.isSample ? (
          <>
            Sample data: a fictional opportunity for the prototype. Photos are illustrative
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

function Gallery({
  images,
  name,
  sample,
  caption,
}: {
  images: string[];
  name: string;
  sample: boolean;
  caption?: string;
}) {
  const [main, ...rest] = images;
  // Real listings have one photo: it takes the full width.
  const single = rest.length === 0;
  return (
    <div
      className={cn(
        "mt-6 grid h-72 gap-2 overflow-hidden rounded-panel sm:h-[26rem]",
        !single && "sm:grid-cols-3 sm:grid-rows-2",
      )}
    >
      <div className={cn("relative", !single && "sm:col-span-2 sm:row-span-2")}>
        {caption && (
          <span className="absolute bottom-3 left-3 z-10 rounded bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white">
            {caption}
          </span>
        )}
        <Image
          src={main}
          alt={sample ? `${name} (illustrative photo)` : name}
          fill
          priority
          sizes={single ? "(min-width: 1280px) 1216px, 100vw" : "(min-width: 640px) 66vw, 100vw"}
          className="object-cover"
        />
      </div>
      {rest.slice(0, 2).map((src) => (
        <div key={src} className="relative hidden sm:block">
          <Image src={src} alt="" fill sizes="33vw" className="object-cover" />
        </div>
      ))}
    </div>
  );
}

function MapBlock({ p }: { p: Property }) {
  return (
    <div>
      <div className="overflow-hidden rounded-panel border border-line">
        <LocationMap
          lat={p.lat}
          lng={p.lng}
          label={placeName(p)}
          precision={p.isSample ? "sample" : (p.locationPrecision ?? "town")}
        />
      </div>
      <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5 text-crimson" /> {locationNote(p)}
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
  if (p.isSample) return `${placeName(p)}: approximate location (sample)`;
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
    <div className="rounded-panel border border-line p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-sans text-sm font-semibold text-ink">Your mandate</h2>
        <span className={cn("text-xs font-medium", met === rows.length ? "text-ink" : "text-muted-foreground")}>
          {met === rows.length ? "Full match" : `${met} of ${rows.length} criteria`}
        </span>
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.label} className={cn("flex items-center gap-2", !r.ok && "text-muted-foreground")}>
            {r.ok ? <Check className="size-4 text-ink" /> : <Minus className="size-4 text-muted-foreground/60" />}
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdvisorCard({ advisor, children }: { advisor: User | null; children: React.ReactNode }) {
  const initials = advisor?.name.split(" ").map((n) => n[0]).join("") ?? "KF";
  return (
    <div className="rounded-panel bg-ink p-6 text-white">
      <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-white/55">
        Your Knight Frank advisor
      </p>
      <div className="mt-3 flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="font-medium">{advisor?.name ?? "Capital Markets team"}</p>
          {advisor?.title && <p className="text-xs text-white/65">{advisor.title}</p>}
        </div>
      </div>
      {advisor?.phone && (
        <p className="mt-3 flex items-center gap-2 text-sm text-white/80">
          <Phone className="size-3.5" /> {advisor.phone}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function DocumentsCard({ id }: { id: string }) {
  return (
    <div className="rounded-panel border border-line p-5">
      <h2 className="font-sans text-sm font-semibold text-ink">Documents</h2>
      <a
        href={`/property/${id}/im`}
        download
        className="group mt-3 flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:border-ink/40 hover:bg-warm-2"
      >
        <FileText className="size-5 text-crimson" />
        <span className="flex-1">
          <span className="block text-sm font-medium">Information Memorandum</span>
          <span className="block text-xs text-muted-foreground">PDF · sample</span>
        </span>
        <Download className="size-4 text-muted-foreground group-hover:text-ink" />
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
      <header className="mt-5">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {regionLabel(p.region)} · {assetClassLabel(p.assetClass, true)}
        </p>
        <h1 className="mt-2 text-3xl text-ink md:text-[2.6rem] md:leading-tight">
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
          <div className="relative flex h-72 items-center justify-center overflow-hidden rounded-panel bg-ink sm:h-96">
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

          <dl className="mt-6 grid grid-cols-3 divide-x divide-line rounded-panel border border-line">
            <LockedFigure label="Price guide" value={guide} />
            <LockedFigure label="Region" value={regionLabel(p.region)} />
            <LockedFigure label="Asset class" value={assetClassLabel(p.assetClass, true)} />
          </dl>

          <h2 className="mt-10 text-2xl text-ink">What you receive after signing</h2>
          <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {[
              "Name, address and location map",
              "Asking price, net income and yield",
              "Tenancy, lease terms and occupancy",
              "Information Memorandum (PDF)",
            ].map((x) => (
              <li key={x} className="flex gap-3 rounded-lg bg-warm-2 p-4">
                <Check className="mt-0.5 size-4 shrink-0 text-ink" /> {x}
              </li>
            ))}
          </ul>
        </div>

        {user.role === "investor" && (
          <aside className="space-y-5 lg:sticky lg:top-[92px] lg:self-start">
            <div className="rounded-panel border border-line p-6">
              <h2 className="font-sans text-base font-semibold text-ink">Sign the NDA to unlock</h2>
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
                variant="outline"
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
      <dt className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-heading text-lg text-ink sm:text-xl">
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-2xl text-ink">{title}</h2>
      {children}
    </section>
  );
}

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
