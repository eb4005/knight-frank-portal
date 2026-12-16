import { Check, Lock, LockOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SaveHeart } from "@/components/property/save-button";
import { formatIncome, formatPrice, formatSize, formatYield, priceLabel } from "@/lib/format";
import type { Listing, LockedTeaser } from "@/lib/filters";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Property } from "@/lib/types";

// Listing cards (Capital Access design): photo with the asset class, then the
// two figures investors scan first (price and yield) in large serif type, then
// income, size and tenure. Figures are charcoal; crimson is kept for actions.

/** Renders a portal listing: the full card, or the locked teaser before an NDA. */
export function ListingCard({
  listing,
  priority,
  userId,
}: {
  listing: Listing;
  priority?: boolean;
  /** Investors only: shows the save (shortlist) button on the photo. */
  userId?: string;
}) {
  return listing.locked ? (
    <LockedCard teaser={listing.teaser} />
  ) : (
    <PropertyCard property={listing.property} fitsMandate={listing.fits} priority={priority} userId={userId} />
  );
}

const cardClass =
  "group relative flex flex-col overflow-hidden rounded-panel border border-line bg-white transition-colors duration-200 hover:border-ink focus-within:border-ink";

export function PropertyCard({
  property: p,
  fitsMandate = false,
  priority = false,
  userId,
}: {
  property: Property;
  fitsMandate?: boolean;
  priority?: boolean;
  userId?: string;
}) {
  const size = formatSize(p);
  return (
    <article className={cardClass}>
      <div className="relative h-[200px] overflow-hidden bg-warm">
        {p.images[0] && (
          <Image
            src={p.images[0]}
            alt=""
            fill
            priority={priority}
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        )}
        <span className="absolute bottom-3 left-3 rounded bg-white px-2 py-1 text-[11px] font-medium text-ink">
          {assetClassLabel(p.assetClass, true)}
        </span>
        {(p.status === "under-offer" || p.confidential) && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded bg-ink px-2 py-1 text-[11px] font-medium text-white">
            {p.status === "under-offer" ? (
              "Under offer"
            ) : (
              <>
                <LockOpen className="size-3 text-crimson" /> Confidential
              </>
            )}
          </span>
        )}
        {userId && (
          <div className="absolute right-3 top-3 z-10">
            <SaveHeart userId={userId} propertyId={p.id} name={p.name} />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-[18px]">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {placeName(p)}
        </p>
        <h3 className="mb-4 mt-1.5 line-clamp-2 text-[21px] leading-[1.15] text-ink">
          {/* The whole card is clickable through this link (stretched over the card). */}
          <Link href={`/property/${p.id}`} className="outline-none after:absolute after:inset-0">
            {p.name}
          </Link>
        </h3>

        <div className="mb-3 grid grid-cols-2 border-t border-ink pt-3">
          <BigFigure label={priceLabel(p)} value={formatPrice(p)} />
          <BigFigure
            label={p.yieldCalculated ? "Gross yield (calc.)" : "Net initial yield"}
            value={p.yield == null ? "–" : formatYield(p.yield)}
          />
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-[10px] uppercase leading-5 tracking-[0.08em] text-muted-foreground">
            {p.incomeType === "noi" ? "NOI" : p.incomeType === "rent" ? "Rent" : "Net income"}
          </dt>
          <dd className="text-right">{p.netIncome == null ? formatIncome(p) : `${formatIncome(p)} p.a.`}</dd>
          <dt className="text-[10px] uppercase leading-5 tracking-[0.08em] text-muted-foreground">
            {p.sizeBasis ?? "Size"}
          </dt>
          <dd className="text-right">{size ?? (p.keys ? `${p.keys} keys` : "Not stated")}</dd>
          <dt className="text-[10px] uppercase leading-5 tracking-[0.08em] text-muted-foreground">Tenure</dt>
          <dd className="text-right capitalize">{p.tenure}</dd>
        </dl>

        <div className="flex-1" />
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          {fitsMandate ? (
            <span className="inline-flex items-center gap-1 font-medium text-ink">
              <Check className="size-3.5" /> Fits mandate
            </span>
          ) : (
            <span className="text-muted-foreground">{regionLabel(p.region)}</span>
          )}
          <span className="text-muted-foreground">
            {p.isSample ? "Sample data" : p.imageCaption ? `KF tracker · ${p.imageCaption}` : "KF tracker"}
          </span>
        </div>
      </div>
    </article>
  );
}

function BigFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[10px] uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="mt-0.5 whitespace-nowrap font-heading text-2xl leading-tight text-ink">
        <MoneyText value={value} />
      </p>
    </div>
  );
}

/** "AUD 168m" → small "AUD" + large "168m", so values fit one line. */
export function MoneyText({ value }: { value: string }) {
  const match = /^([A-Z]{3}) (.+)$/.exec(value);
  if (!match) return <>{value}</>;
  return (
    <>
      <span className="mr-0.5 font-sans text-[10px] font-medium tracking-wide opacity-70">{match[1]}</span>
      {match[2]}
    </>
  );
}

/** "Duisburg, Germany"; city-states show once ("Singapore", "Hong Kong"). */
export function placeName(p: Pick<Property, "city" | "country">) {
  return p.city === p.country ? p.city : `${p.city}, ${p.country}`;
}

/** Confidential deal before NDA: only region, asset class and a price guide band. */
function LockedCard({ teaser: t }: { teaser: LockedTeaser }) {
  return (
    <article className={cardClass}>
      <div className="relative grid h-[200px] place-items-center overflow-hidden bg-ink text-white">
        <Image
          src={t.image}
          alt=""
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
          className="scale-110 object-cover opacity-30 blur-md"
        />
        <div className="relative flex flex-col items-center gap-2">
          <span className="flex size-11 items-center justify-center rounded-full border border-white/30 bg-white/10">
            <Lock className="size-5 text-crimson" />
          </span>
          <span className="text-[11px] font-medium uppercase tracking-[0.18em]">Confidential</span>
        </div>
        <span className="absolute bottom-3 left-3 rounded bg-white px-2 py-1 text-[11px] font-medium text-ink">
          {assetClassLabel(t.assetClass, true)}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-[18px]">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {regionLabel(t.region)}
        </p>
        <h3 className="mb-4 mt-1.5 text-[21px] leading-[1.15] text-ink">
          <Link href={`/property/${t.id}`} className="outline-none after:absolute after:inset-0">
            Off-market opportunity
          </Link>
        </h3>
        {/* Only a wide price band is shown before the NDA. */}
        <div className="mb-3 border-t border-ink pt-3">
          <BigFigure label="Price guide" value={t.priceGuide} />
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Name, location and full figures are released after you sign a non-disclosure agreement.
        </p>
        <div className="flex-1" />
        <div className="mt-3.5 border-t border-line pt-3 text-xs">
          <span className="font-medium text-ink">
            <span className="border-b border-crimson pb-0.5">Sign NDA to unlock</span> →
          </span>
        </div>
      </div>
    </article>
  );
}
