import { Check, Lock, LockOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SaveHeart } from "@/components/property/save-button";
import { MoneyText, placeName } from "@/components/property-card";
import { formatIncome, formatPrice, formatSize, formatYield, priceLabel } from "@/lib/format";
import type { Listing, LockedTeaser } from "@/lib/filters";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Property } from "@/lib/types";

// "Immersive" cards, used only for the Overview's recommendations: one photo
// behind the whole card, fading to charcoal, with white type over it. The same
// data, links and save control as the portal cards (components/property-card.tsx),
// which keep their own look everywhere else.

const shell =
  "group relative isolate flex min-h-[clamp(410px,32vw,485px)] min-w-0 flex-col overflow-hidden rounded-lg bg-[#192326] text-white focus-within:ring-2 focus-within:ring-crimson focus-within:ring-offset-2";
const fade =
  "pointer-events-none absolute inset-0 -z-[1] bg-[linear-gradient(0deg,rgba(11,23,27,0.97)_0%,rgba(13,23,30,0.88)_38%,rgba(13,23,30,0)_89%)]";
const imgClass =
  "object-cover transition-transform duration-[600ms] ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-[1.045]";
const sizes = "(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw";

export function ImmersiveListingCard({ listing, priority, userId }: { listing: Listing; priority?: boolean; userId?: string }) {
  return listing.locked ? (
    <ImmersiveLocked teaser={listing.teaser} />
  ) : (
    <ImmersiveProperty p={listing.property} fits={listing.fits} priority={priority} userId={userId} />
  );
}

function ImmersiveProperty({ p, fits, priority, userId }: { p: Property; fits: boolean; priority?: boolean; userId?: string }) {
  const size = formatSize(p) ?? (p.keys ? `${p.keys} keys` : null);
  const income = p.netIncome == null ? formatIncome(p) : `${formatIncome(p)} p.a.`;
  return (
    <article className={shell}>
      <div className="absolute inset-0 -z-[2]">
        {p.images[0] && <Image src={p.images[0]} alt="" fill priority={priority} sizes={sizes} className={imgClass} />}
      </div>
      <div aria-hidden className={fade} />

      {(p.status === "under-offer" || p.confidential) && (
        <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded bg-ink/85 px-2 py-1 text-[11px] font-medium text-white">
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

      <div className="mt-auto px-[18px] pt-16">
        <p className="text-[11px] uppercase tracking-[0.12em] text-white/85">
          {placeName(p)} · {assetClassLabel(p.assetClass, true)}
        </p>
        <h3 className="mb-[18px] mt-[7px] min-h-[2.32em] font-heading text-[clamp(21px,1.65vw,27px)] leading-[1.16] tracking-[-0.028em] [overflow-wrap:anywhere]">
          {/* The whole card opens the property (link stretched over the card). */}
          <Link href={`/property/${p.id}`} className="outline-none after:absolute after:inset-0">
            {p.name}
          </Link>
        </h3>
        <div className="grid grid-cols-2 gap-2 border-t border-white/35 py-4 text-xs tabular-nums">
          <Metric label={priceLabel(p)} value={formatPrice(p)} />
          <Metric label={p.yieldCalculated ? "Gross yield (calc.)" : "Net initial yield"} value={p.yield == null ? "–" : formatYield(p.yield)} />
        </div>
        <p className="border-t border-white/35 py-2.5 text-xs text-white/80">
          {[income, size, p.tenure === "freehold" ? "Freehold" : "Leasehold"].filter(Boolean).join(" · ")}
        </p>
        <div className="flex min-h-[45px] flex-wrap items-center justify-between gap-2 border-t border-white/35 text-xs">
          {fits ? (
            <span className="inline-flex items-center gap-1 font-medium">
              <Check className="size-3.5" /> Fits mandate
            </span>
          ) : (
            <span className="text-white/75">{regionLabel(p.region)}</span>
          )}
          <span className="text-white/75">
            {p.isSample ? "Sample data" : p.imageCaption ? `KF tracker · ${p.imageCaption}` : "KF tracker"}
          </span>
        </div>
      </div>
    </article>
  );
}

function ImmersiveLocked({ teaser: t }: { teaser: LockedTeaser }) {
  return (
    <article className={shell}>
      {/* Protected imagery: blurred and dimmed, as on the portal's locked cards */}
      <div className="absolute inset-0 -z-[2]">
        <Image src={t.image} alt="" fill sizes={sizes} className="scale-110 object-cover opacity-30 blur-md" />
      </div>
      <div aria-hidden className={fade} />
      <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded bg-ink/85 px-2 py-1 text-[11px] font-medium text-white">
        <Lock className="size-3 text-crimson" /> Confidential
      </span>

      <div className="mt-auto px-[18px] pt-16">
        <p className="text-[11px] uppercase tracking-[0.12em] text-white/85">
          {regionLabel(t.region)} · {assetClassLabel(t.assetClass, true)}
        </p>
        <h3 className="mb-[18px] mt-[7px] min-h-[2.32em] font-heading text-[clamp(21px,1.65vw,27px)] leading-[1.16] tracking-[-0.028em]">
          <Link href={`/property/${t.id}`} className="outline-none after:absolute after:inset-0">
            Off-market opportunity
          </Link>
        </h3>
        <div className="border-t border-white/35 py-4 text-xs tabular-nums">
          <Metric label="Price guide" value={t.priceGuide} />
        </div>
        <p className="border-t border-white/35 py-2.5 text-xs text-white/80">
          Name, location and full figures are released after you sign a non-disclosure agreement.
        </p>
        <div className="flex min-h-[45px] items-center border-t border-white/35 text-xs font-medium">
          <span className="border-b border-crimson pb-0.5">Sign NDA to unlock</span>&nbsp;→
        </div>
      </div>
    </article>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <span className="block truncate text-white/80">{label}</span>
      <span className="mt-1 block whitespace-nowrap font-heading text-[clamp(21px,1.6vw,28px)] tracking-[-0.035em]">
        <MoneyText value={value} />
      </span>
    </div>
  );
}
