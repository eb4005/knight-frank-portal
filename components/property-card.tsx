import { Check, Lock } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatArea, formatMoney, formatYield } from "@/lib/format";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Currency, Property } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * A data-first listing card: photo, name, location, and the three numbers
 * investors scan for (price, yield, income). Confidential deals render as a
 * locked card until the investor has signed an NDA.
 */
export function PropertyCard({
  property: p,
  locked = false,
  fitsMandate = false,
  priority = false,
}: {
  property: Property;
  locked?: boolean;
  fitsMandate?: boolean;
  priority?: boolean;
}) {
  if (locked) return <LockedCard property={p} />;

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
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-brand-navy">
          {assetClassLabel(p.assetClass, true)}
        </span>
        {p.status === "under-offer" && (
          <span className="absolute right-3 top-3 rounded-full bg-brand-navy px-2.5 py-1 text-[11px] font-medium text-white">
            Under offer
          </span>
        )}
        {p.isSample && <SampleTag />}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {placeName(p)}
        </p>
        <h3 className="mt-1.5 line-clamp-1 font-heading text-lg leading-snug text-brand-navy">
          {p.name}
        </h3>

        <dl className="mt-4 grid grid-cols-3 gap-3 border-y py-3.5">
          <Metric label="Price" value={formatMoney(p.price, p.currency)} />
          <Metric
            label="Yield"
            value={p.yield == null ? "Dev." : formatYield(p.yield)}
            emphasis
          />
          <Metric
            label="Income"
            value={p.netIncome ? formatMoney(p.netIncome, p.currency) : "n/a"}
          />
        </dl>

        <div className="mt-3.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {formatArea(p.size)} · <span className="capitalize">{p.tenure}</span>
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

function SampleTag() {
  return (
    <span className="absolute bottom-2.5 left-3 rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/90 backdrop-blur-sm">
      Sample data
    </span>
  );
}

/** Confidential deal before NDA: only region, asset class and a price guide band. */
function LockedCard({ property: p }: { property: Property }) {
  return (
    <Link
      href={`/property/${p.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-navy/25 hover:shadow-lg"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-brand-navy">
        {p.images[0] && (
          <Image
            src={p.images[0]}
            alt=""
            fill
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
            className="scale-110 object-cover opacity-40 blur-md"
          />
        )}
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
          {regionLabel(p.region)} · {assetClassLabel(p.assetClass, true)}
        </p>
        <h3 className="mt-1.5 font-heading text-lg leading-snug text-brand-navy">
          Off-market opportunity
        </h3>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-y py-3.5">
          <Metric label="Price guide" value={priceBand(p.price, p.currency)} />
          <Metric label="Yield" value="NDA" />
        </dl>
        <span className="mt-3.5 text-xs font-medium text-brand-navy transition-colors group-hover:text-brand-red">
          Sign NDA to unlock details →
        </span>
      </div>
    </Link>
  );
}

/**
 * A deliberately wide price guide for confidential deals, e.g. €128m → "€100m–€200m":
 * enough to qualify interest without revealing the asking price.
 * The band is a "round" step (1, 2, 2.5 or 5 × 10ⁿ) at least 40% of the price.
 */
export function priceBand(price: number, currency: Currency) {
  const magnitude = Math.pow(10, Math.floor(Math.log10(price * 0.4)));
  const step =
    [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((s) => s >= price * 0.4) ??
    10 * magnitude;
  const low = Math.floor(price / step) * step;
  const from = formatMoney(low, currency);
  const to = formatMoney(low + step, currency);
  // "SAR 500m–SAR 750m" → "SAR 500m–750m"
  return `${from}–${to.startsWith(`${currency} `) ? to.slice(4) : to}`;
}
