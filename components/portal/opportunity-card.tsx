"use client";

import { ArrowUpRight, Check, Lock, LockOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { MoneyText, placeName } from "@/components/property-card";
import { SaveHeart } from "@/components/property/save-button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatIncome, formatPrice, formatSize, formatYield, priceLabel } from "@/lib/format";
import type { Listing, LockedTeaser } from "@/lib/filters";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useCompare } from "./compare-tray";

// Opportunities grid cards (Capital Access design): the photo with the place
// and name over a dark gradient, the asset class and mandate match, the two
// headline figures in dark green serif, then Compare and Quick view. Used only
// in the portal's card view; favourites and compare keep the standard card.

const shell =
  "group relative flex min-w-0 flex-col rounded-[4px] bg-white shadow-[0_0_0_1px_#20271713] transition-shadow duration-200 hover:shadow-[0_0_0_1px_#20271730,0_10px_30px_#1929250f]";
const cover = "relative isolate aspect-[1.65] overflow-hidden rounded-t-[4px] bg-[#20362e]";
const fade =
  "pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,#070f12da,rgba(9,15,17,.39)_30%,transparent_68%)]";
const imgClass =
  "object-cover transition-transform duration-[550ms] ease-out motion-reduce:transition-none group-hover:scale-[1.035] group-focus-within:scale-[1.035]";
const sizes = "(min-width: 1280px) 30vw, (min-width: 640px) 50vw, 100vw";
const title = "mt-1 font-heading text-[clamp(24px,1.75vw,26px)] leading-[1.1] tracking-[-0.015em] [overflow-wrap:anywhere]";
const city = "text-[10.5px] uppercase tracking-[0.17em]";
const actBtn =
  "relative z-[3] inline-flex items-center gap-2 rounded-[4px] py-1.5 text-[13.5px] text-ink transition-colors hover:text-[#103b2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

export function OpportunityCard({
  listing,
  priority,
  userId,
  mandate,
}: {
  listing: Listing;
  priority?: boolean;
  userId?: string;
  mandate?: Mandate;
}) {
  return listing.locked ? (
    <LockedOpportunity teaser={listing.teaser} />
  ) : (
    <OpenOpportunity p={listing.property} fits={listing.fits} priority={priority} userId={userId} mandate={mandate} />
  );
}

function OpenOpportunity({
  p,
  fits,
  priority,
  userId,
  mandate,
}: {
  p: Property;
  fits: boolean;
  priority?: boolean;
  userId?: string;
  mandate?: Mandate;
}) {
  const { ids, toggle } = useCompare();
  const picked = ids.includes(p.id);
  return (
    <article className={shell}>
      <div className={cover}>
        {p.images[0] && <Image src={p.images[0]} alt="" fill priority={priority} sizes={sizes} className={imgClass} />}
        <div aria-hidden className={fade} />
        {(p.status === "under-offer" || p.confidential) && (
          <span className="absolute left-3 top-3 z-[3] inline-flex items-center gap-1.5 rounded-[4px] bg-[#111c20df] px-2 py-1 text-[10.5px] font-medium uppercase tracking-wide text-white">
            {p.status === "under-offer" ? (
              "Under offer"
            ) : (
              <>
                <LockOpen className="size-3.5" /> Confidential
              </>
            )}
          </span>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] px-[5%] pb-[5%] text-white">
          <p className={city}>
            {placeName(p)}
            {p.isSample && <span className="opacity-70"> · Sample data</span>}
          </p>
          <h3 className={title}>
            {/* The whole card opens the property (link stretched over the card). */}
            <Link
              href={`/property/${p.id}`}
              className="pointer-events-auto outline-none after:absolute after:inset-0 after:z-[2] after:rounded-[4px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-[3px] focus-visible:after:outline-crimson"
            >
              {p.name}
            </Link>
          </h3>
        </div>
      </div>
      {userId && (
        <div className="absolute right-3 top-3 z-[3]">
          <SaveHeart userId={userId} propertyId={p.id} name={p.name} />
        </div>
      )}

      <div className="flex flex-1 flex-col px-[5%] text-[13.5px]">
        <div className="flex min-h-[42px] flex-wrap items-center justify-between gap-1 py-2 text-[13px] text-[#333836]">
          <span>{assetClassLabel(p.assetClass, true)}</span>
          {fits && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#103b2e]">
              <Check className="size-3.5" /> Mandate match
            </span>
          )}
        </div>
        <Figures p={p} />
        <div className="flex-1" />
        <div className="flex min-h-[44px] items-center justify-between gap-2 py-[3px]">
          <button type="button" aria-pressed={picked} aria-label={`Compare ${p.name}`} onClick={() => toggle(p.id)} className={actBtn}>
            <span
              aria-hidden
              className={cn(
                "flex size-4 items-center justify-center rounded-[3px] border transition-colors",
                picked ? "border-[#103b2e] bg-[#103b2e] text-white" : "border-[#9aa39c] bg-white",
              )}
            >
              {picked && <Check className="size-3" strokeWidth={3} />}
            </span>
            Compare
          </button>
          <QuickView p={p} fits={fits} mandate={mandate} picked={picked} onToggle={() => toggle(p.id)} />
        </div>
      </div>
    </article>
  );
}

function Figures({ p }: { p: Property }) {
  return (
    <div className="grid grid-cols-2 border-y border-[#e1e4df] py-3.5 tabular-nums">
      <Figure label={priceLabel(p)} value={formatPrice(p)} />
      <Figure
        label={p.yieldCalculated ? "Gross yield (calc.)" : "Net initial yield"}
        value={p.yield == null ? "–" : formatYield(p.yield)}
        divided
      />
    </div>
  );
}

function Figure({ label, value, divided }: { label: string; value: string; divided?: boolean }) {
  return (
    <div className={divided ? "min-w-0 border-l border-[#d9ddd8] pl-[13%]" : "min-w-0 pr-3"}>
      <p className="truncate text-[10px] uppercase tracking-[0.11em] text-[#555b58]">{label}</p>
      <p className="mt-1 whitespace-nowrap font-heading text-[25px] leading-[1.15] text-[#103b2e]">
        <MoneyText value={value} />
      </p>
    </div>
  );
}

/** How the deal sits against the investor's minimum yield, from the real figures. */
function mandateNote(p: Property, fits: boolean, mandate?: Mandate) {
  const fallback = [placeName(p), p.tenure === "freehold" ? "Freehold" : "Leasehold", formatSize(p)].filter(Boolean).join(" · ");
  if (!fits || mandate?.minYield == null || p.yield == null) return fallback;
  const bps = Math.round((p.yield - mandate.minYield) * 100);
  if (bps === 0) return "Meets your minimum yield.";
  if (bps < 0) return fallback;
  return `Net initial yield is ${bps} basis points above your ${mandate.minYield}% minimum.`;
}

const drawer =
  "w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-[min(460px,100vw)] data-[side=right]:sm:max-w-[460px] data-open:duration-[280ms]";
const quickBtn =
  "relative z-[3] inline-flex items-center gap-1.5 py-1.5 text-[13.5px] text-ink transition-colors hover:text-[#103b2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

function QuickView({
  p,
  fits,
  mandate,
  picked,
  onToggle,
}: {
  p: Property;
  fits: boolean;
  mandate?: Mandate;
  picked: boolean;
  onToggle: () => void;
}) {
  const size = formatSize(p) ?? (p.keys ? `${p.keys} keys` : "Not stated");
  const rows: [string, string][] = [
    [priceLabel(p), formatPrice(p)],
    [p.yieldCalculated ? "Gross yield (calc.)" : "Net initial yield", p.yield == null ? "–" : formatYield(p.yield)],
    [p.incomeType === "noi" ? "NOI" : p.incomeType === "rent" ? "Rent" : "Net income p.a.", formatIncome(p)],
    [p.sizeBasis ?? "Size", size],
    ["Tenure", p.tenure === "freehold" ? "Freehold" : "Leasehold"],
  ];
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button type="button" aria-label={`Quick view of ${p.name}`} className={quickBtn}>
          Quick view <ArrowUpRight className="size-4" />
        </button>
      </SheetTrigger>
      <SheetContent side="right" className={drawer}>
        <div className="p-6 pt-12">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Investment snapshot{p.isSample ? " · Sample data" : ""}
          </p>
          <div className="relative mt-3 aspect-[1.65] overflow-hidden rounded-[4px] bg-warm">
            {p.images[0] && <Image src={p.images[0]} alt="" fill sizes="460px" className="object-cover" />}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {placeName(p)} · {assetClassLabel(p.assetClass, true)}
            {p.confidential ? " · Confidential" : ""}
          </p>
          <SheetTitle className="mt-1 font-heading text-[28px] font-normal leading-[1.1] text-ink">{p.name}</SheetTitle>
          <SheetDescription className="mt-2 text-sm text-[#333836]">{mandateNote(p, fits, mandate)}</SheetDescription>
          <dl className="mt-4 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 border-b border-[#e4e1da] py-3">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium tabular-nums text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href={`/property/${p.id}`}
              className="inline-flex h-11 items-center rounded-[5px] bg-crimson px-5 text-[15px] font-medium text-white transition-colors hover:bg-crimson-dark"
            >
              View opportunity →
            </Link>
            <SheetClose asChild>
              <button
                type="button"
                onClick={onToggle}
                className="inline-flex h-11 items-center rounded-[5px] border border-[#c9cfc9] bg-white px-5 text-[15px] text-ink transition-colors hover:border-ink"
              >
                {picked ? "Remove from comparison" : "Add to comparison"}
              </button>
            </SheetClose>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Confidential deal before NDA: only region, asset class and a price guide band. */
function LockedOpportunity({ teaser: t }: { teaser: LockedTeaser }) {
  return (
    <article className={shell}>
      <div className={cover}>
        <Image src={t.image} alt="" fill sizes={sizes} className="scale-110 object-cover opacity-40 blur-md" />
        <div aria-hidden className={fade} />
        <span className="absolute left-1/2 top-[38%] z-[1] flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-white/10">
          <Lock className="size-5 text-crimson" />
        </span>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] px-[5%] pb-[5%] text-white">
          <p className={city}>{regionLabel(t.region)} · Confidential</p>
          <h3 className={title}>
            <Link
              href={`/property/${t.id}`}
              className="pointer-events-auto outline-none after:absolute after:inset-0 after:z-[2] after:rounded-[4px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-[3px] focus-visible:after:outline-crimson"
            >
              Off-market opportunity
            </Link>
          </h3>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-[5%] text-[13.5px]">
        <div className="flex min-h-[42px] items-center py-2 text-[13px] text-[#333836]">
          {assetClassLabel(t.assetClass, true)}
        </div>
        {/* Only a wide price band is shown before the NDA. */}
        <div className="border-y border-[#e1e4df] py-3.5 tabular-nums">
          <Figure label="Price guide" value={t.priceGuide} />
        </div>
        <div className="flex-1" />
        <div className="flex min-h-[44px] items-center justify-between gap-2 py-[3px] text-[13px]">
          <span className="text-muted-foreground">Details under NDA</span>
          <span className="font-medium text-ink">
            <span className="border-b border-crimson pb-0.5">Sign NDA to unlock</span> →
          </span>
        </div>
      </div>
    </article>
  );
}
