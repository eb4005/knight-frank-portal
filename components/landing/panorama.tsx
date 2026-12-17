"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ASSET_CLASSES, type AssetClassId, type RegionId } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

/** One market in the directory: its photo and how many deals it has per asset class. */
export type Market = {
  id: RegionId;
  label: string;
  image: string;
  /** Deals the investor can see here (locked teasers included, as in the portal), by asset class. */
  counts: Partial<Record<AssetClassId, number>>;
};

const total = (m: Market, asset: AssetClassId | "") =>
  asset ? (m.counts[asset] ?? 0) : Object.values(m.counts).reduce((a, b) => a + (b ?? 0), 0);

const portalHref = (region: RegionId | null, asset: AssetClassId | "") => {
  const p = new URLSearchParams();
  if (region) p.set("region", region);
  if (asset) p.set("asset", asset);
  const q = p.toString();
  return q ? `/portal?${q}` : "/portal";
};

const opportunities = (n: number) => `${n} ${n === 1 ? "opportunity" : "opportunities"}`;

/**
 * The Overview panorama: one wide photograph per market. "Global markets" sits
 * on the right of the same photo. Pointing at a row with a mouse, or moving
 * to it with the keyboard, previews that market (photo, caption, count);
 * clicking, tapping or Enter opens its results. The asset-class menu under
 * the photo changes every count and link. No autoplay.
 */
export function Panorama({ markets, initial }: { markets: Market[]; initial: RegionId }) {
  const [active, setActive] = useState<RegionId>(initial);
  // The photo underneath stays visible while the new one fades in: no blank flash.
  const [previous, setPrevious] = useState<RegionId | null>(null);
  const [asset, setAsset] = useState<AssetClassId | "">("");
  // Only the first photo loads with the page; the rest load once it has rendered.
  const [preload, setPreload] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPreload(true), 300);
    return () => clearTimeout(t);
  }, []);

  const preview = (id: RegionId) => {
    if (id === active) return;
    setPrevious(active);
    setActive(id);
  };
  const current = markets.find((m) => m.id === active)!;
  const allCount = markets.reduce((s, m) => s + total(m, asset), 0);

  return (
    <>
      <section
        aria-labelledby="global-markets"
        data-panorama
        className="relative isolate overflow-hidden bg-[#192426] text-white md:flex md:h-[clamp(410px,32vw,495px)]"
      >
        {markets.map((m) => {
          const on = m.id === active;
          const under = m.id === previous;
          if (!on && !under && !preload) return null;
          return (
            <Image
              key={m.id}
              src={m.image}
              alt=""
              fill
              priority={m.id === initial}
              loading={m.id === initial ? undefined : "eager"}
              quality={90}
              sizes="(min-width: 1440px) 1344px, 100vw"
              data-scene={m.id}
              className={cn(
                "pointer-events-none object-cover transition-[opacity,transform] ease-out [transition-duration:420ms,650ms] motion-reduce:transition-none motion-reduce:[transition-duration:0s]",
                on ? "z-[-2] scale-100 opacity-100" : under ? "z-[-3] scale-100 opacity-100" : "z-[-4] scale-[1.025] opacity-0",
              )}
            />
          );
        })}
        {/* Dark gradient behind the directory (right) and the caption (lower left) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-[1] bg-[linear-gradient(0deg,rgba(4,17,19,0.96)_0%,rgba(7,21,24,0.81)_55%,rgba(7,21,24,0)_100%)] md:bg-[linear-gradient(90deg,rgba(0,0,0,0)_33%,rgba(9,22,25,0.19)_47%,rgba(8,21,24,0.74)_69%,rgba(5,20,23,0.91)),linear-gradient(20deg,rgba(7,16,19,0.85),rgba(7,16,19,0)_55%)]"
        />

        {/* Caption: the highlighted market */}
        <div className="px-5 pb-6 pt-28 md:w-[61%] md:self-end md:pb-[3.5%] md:pl-[4%] md:pt-0 max-[999px]:md:w-[56%]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em]">Featured market</p>
          <h2 data-caption className="mb-3.5 mt-1.5 text-[34px] leading-[1.05] tracking-[-0.035em] md:text-[clamp(40px,4.6vw,74px)]">
            {current.label}
          </h2>
          <Link
            href={portalHref(current.id, asset)}
            data-caption-link
            className="inline-flex items-center gap-2 border-b border-white pb-1 text-base text-white transition-colors hover:border-crimson focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Explore {opportunities(total(current, asset))}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>

        {/* Global markets directory */}
        <div className="grid grid-cols-2 gap-x-3 px-5 pb-5 md:flex md:w-[39%] md:flex-col md:justify-center md:px-[4%] md:py-[2.2%] max-[999px]:md:w-[44%]">
          <h2 id="global-markets" className="col-span-2 mb-2 text-2xl tracking-[-0.03em] md:mb-3 md:text-[32px]">
            Global markets
          </h2>
          <ul className="contents md:block md:h-[min(88%,352px)] md:border-b md:border-white/35">
            {markets.map((m) => {
              const on = m.id === active;
              const n = total(m, asset);
              return (
                <li key={m.id} className="md:h-[12.5%]">
                  <Link
                    href={portalHref(m.id, asset)}
                    data-market={m.id}
                    data-active={on || undefined}
                    aria-current={on ? "true" : undefined}
                    aria-label={`${m.label}: ${opportunities(n)}`}
                    onPointerMove={(e) => e.pointerType === "mouse" && preview(m.id)}
                    onFocus={() => preview(m.id)}
                    className={cn(
                      "flex h-full min-h-[46px] items-center gap-1 border-t border-white/35 px-0.5 text-[13px] text-white transition-[background-color,padding] duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white md:min-h-[36px] md:gap-5 md:font-heading md:text-lg",
                      on && "bg-white/10 pl-2 pr-1 shadow-[inset_3px_0_#ef1848] md:pl-[15px] md:pr-2.5",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{m.label}</span>
                    <span className="font-sans text-xs tabular-nums md:text-sm">{n}</span>
                    <span aria-hidden className="font-sans text-sm md:text-[19px]">
                      →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="absolute right-2 top-2 rounded bg-black/35 px-1.5 py-0.5 text-[10px] text-white/75">
          Illustrative image
        </p>
      </section>

      {/* Asset class: applies to every count and link above */}
      <div className="mb-10 mt-5 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="sr-only sm:not-sr-only">Asset class</span>
          <select
            value={asset}
            onChange={(e) => setAsset(e.target.value as AssetClassId | "")}
            data-asset-select
            className="h-11 max-w-[70vw] rounded-md border border-[#cccfc9] bg-white px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-crimson/40"
          >
            <option value="">All asset classes</option>
            {ASSET_CLASSES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <Link
          href={portalHref(null, asset)}
          className="inline-flex items-center gap-1.5 border-b border-crimson pb-0.5 text-sm font-medium text-ink transition-colors hover:text-crimson"
        >
          Browse {opportunities(allCount)} <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </>
  );
}
