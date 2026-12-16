import { Check, Lock, LockOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatMoney, formatPrice, formatSize, formatYield } from "@/lib/format";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Listing, LockedTeaser } from "@/lib/filters";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Renders a portal listing: the full card, or the locked teaser before an NDA. */
export function ListingCard({ listing, priority }: { listing: Listing; priority?: boolean }) {
  return listing.locked ? (
    <LockedCard teaser={listing.teaser} />
  ) : (
    <PropertyCard property={listing.property} fitsMandate={listing.fits} priority={priority} />
  );
}

/**
 * A data-first listing card: photo, name, location, and the three numbers
 * investors scan for (price, yield, income).
 */
export function PropertyCard({
  property: p,
  fitsMandate = false,
  priority = false,
}: {
  property: Property;
  fitsMandate?: boolean;
  priority?: boolean;
}) {
  return (
    <Link
      href={`/property/${p.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-navy/25 hover:shadow-lg"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-muted">
        {p.images[0] && (
          <Image
            src={p.images[0]}
            alt=""
            fill
            priority={priority}
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-brand-navy shadow-sm ring-1 ring-black/10">
          {assetClassLabel(p.assetClass, true)}
        </span>
        {(p.status === "under-offer" || p.confidential) && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand-navy px-2.5 py-1 text-[11px] font-medium text-white">
            {p.status === "under-offer" ? (
              "Under offer"
            ) : (
              <>
                <LockOpen className="size-3" /> Confidential
              </>
            )}
          </span>
        )}
        {p.isSample ? <SampleTag /> : p.imageCaption && <SampleTag label={p.imageCaption} />}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {placeName(p)}
        </p>
        <h3 className="mt-1.5 line-clamp-1 font-heading text-lg leading-snug text-brand-navy">
          {p.name}
        </h3>

        <dl className="mt-4 grid grid-cols-3 gap-3 border-y py-3.5">
          {/* A dash means the figure is not published (or, for development deals, no income yet). */}
          <Metric label={p.priceType === "guide" ? "Guide" : "Price"} value={formatPrice(p)} />
          <Metric
            label={p.yieldCalculated ? "Yield (gross)" : "Yield"}
            value={p.yield == null ? "–" : formatYield(p.yield)}
            emphasis
          />
          <Metric
            label="Income"
            value={p.netIncome == null ? "–" : formatMoney(p.netIncome, p.currency)}
          />
        </dl>

        <div className="mt-3.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="first-letter:uppercase">
            {[formatSize(p), p.tenure].filter(Boolean).join(" · ")}
          </span>
          {fitsMandate && (
            <span className="inline-flex items-center gap-1 font-medium text-brand-navy">
              <Check className="size-3.5 text-brand-red" /> Fits mandate
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

function Metric({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 whitespace-nowrap font-heading text-lg leading-tight tabular-nums text-brand-navy",
          emphasis && "text-brand-red",
        )}
      >
        <MoneyText value={value} />
      </dd>
    </div>
  );
}

/** "AUD 168m" → small "AUD" + large "168m", so values fit one line in the card. */
export function MoneyText({ value }: { value: string }) {
  const match = /^([A-Z]{3}) (.+)$/.exec(value);
  if (!match) return <>{value}</>;
  return (
    <>
      <span className="mr-0.5 font-sans text-[10px] font-medium tracking-wide opacity-70">
        {match[1]}
      </span>
      {match[2]}
    </>
  );
}

/** "Duisburg, Germany"; city-states show once ("Singapore", "Hong Kong"). */
export function placeName(p: Pick<Property, "city" | "country">) {
  return p.city === p.country ? p.city : `${p.city}, ${p.country}`;
}

/** Small label on a photo: "Sample data" by default, or e.g. "Architect's CGI". */
function SampleTag({ label = "Sample data" }: { label?: string }) {
  return (
    <span className="absolute bottom-2.5 left-3 rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/90 backdrop-blur-sm">
      {label}
    </span>
  );
}

/** Confidential deal before NDA: only region, asset class and a price guide band. */
function LockedCard({ teaser: t }: { teaser: LockedTeaser }) {
  return (
    <Link
      href={`/property/${t.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-navy/25 hover:shadow-lg"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-brand-navy">
        <Image
          src={t.image}
          alt=""
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
          className="scale-110 object-cover opacity-40 blur-md"
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
          <span className="flex size-11 items-center justify-center rounded-full border border-white/40 bg-white/10 backdrop-blur">
            <Lock className="size-5" />
          </span>
          <span className="text-xs font-medium uppercase tracking-[0.18em]">
            Confidential
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {regionLabel(t.region)} · {assetClassLabel(t.assetClass, true)}
        </p>
        <h3 className="mt-1.5 font-heading text-lg leading-snug text-brand-navy">
          Off-market opportunity
        </h3>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-y py-3.5">
          <Metric label="Price guide" value={t.priceGuide} />
          <Metric label="Yield" value="NDA" />
        </dl>
        <span className="mt-3.5 text-xs font-medium text-brand-navy transition-colors group-hover:text-brand-red">
          Sign NDA to unlock details →
        </span>
      </div>
    </Link>
  );
}
