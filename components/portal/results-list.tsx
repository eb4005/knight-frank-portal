import { Check, Lock, LockOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { placeName } from "@/components/property-card";
import { SaveHeart } from "@/components/property/save-button";
import { listingId, type Listing } from "@/lib/filters";
import {
  formatIncome,
  formatPrice,
  formatSize,
  formatYieldOf,
} from "@/lib/format";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";

/**
 * The compact list view: one row per opportunity, figures in columns, so an
 * investor can scan and compare many deals at once. Same results and order
 * as the cards. Locked (confidential) deals show only their teaser facts.
 */
export function ResultsList({
  results,
  userId,
}: {
  results: Listing[];
  userId?: string;
}) {
  const head =
    "px-3 py-2.5 text-left text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground";
  const num = "px-3 py-3 text-right tabular-nums whitespace-nowrap";
  return (
    // "relative" keeps screen-reader-only text inside the scroll box (no sideways page scroll on phones).
    <div className="relative mt-6 overflow-x-auto rounded-panel border border-line bg-white">
      <table data-results-list className="w-full min-w-[820px] text-sm">
        <thead className="border-b border-line bg-warm-2/60">
          <tr>
            <th scope="col" className={head}>
              Opportunity
            </th>
            <th scope="col" className={head}>
              Asset class
            </th>
            <th scope="col" className={`${head} text-right`}>
              Price
            </th>
            <th scope="col" className={`${head} text-right`}>
              Yield
            </th>
            <th scope="col" className={`${head} text-right`}>
              Net income
            </th>
            <th scope="col" className={`${head} text-right`}>
              Size
            </th>
            <th scope="col" className={head}>
              Tenure
            </th>
            {userId && (
              <th scope="col" className={head}>
                <span className="sr-only">Save</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {results.map((l) => {
            if (l.locked) {
              const t = l.teaser;
              return (
                <tr
                  key={listingId(l)}
                  data-id={t.id}
                  className="relative transition-colors hover:bg-warm-2/60"
                >
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      {/* Protected imagery: blurred, with the padlock, as on the locked cards */}
                      <span className="relative grid h-11 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-ink">
                        <Image
                          src={t.image}
                          alt=""
                          fill
                          sizes="56px"
                          className="scale-110 object-cover opacity-35 blur-[3px]"
                        />
                        <Lock className="relative size-3.5 text-white" />
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/property/${t.id}`}
                          className="font-medium text-ink outline-none after:absolute after:inset-0 focus-visible:underline"
                        >
                          Off-market opportunity
                        </Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {regionLabel(t.region)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                    {assetClassLabel(t.assetClass, true)}
                  </td>
                  <td className={num}>{t.priceGuide}</td>
                  <td
                    colSpan={userId ? 5 : 4}
                    className="px-3 py-3 text-xs text-muted-foreground"
                  >
                    Full figures after NDA
                  </td>
                </tr>
              );
            }
            const p = l.property;
            return (
              <tr
                key={listingId(l)}
                data-id={p.id}
                className="relative transition-colors hover:bg-warm-2/60"
              >
                <td className="max-w-[22rem] px-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative h-11 w-14 shrink-0 overflow-hidden rounded-md bg-warm">
                      {p.images[0] && (
                        <Image
                          src={p.images[0]}
                          alt=""
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      )}
                    </span>
                    <div className="min-w-0">
                      {/* The link covers the whole row; the save button sits above it. */}
                      <Link
                        href={`/property/${p.id}`}
                        className="font-medium text-ink outline-none after:absolute after:inset-0 focus-visible:underline"
                      >
                        {p.confidential && (
                          <LockOpen className="mr-1.5 inline size-3.5 -translate-y-px text-crimson" />
                        )}
                        {p.name}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{placeName(p)}</span>
                        {p.status === "under-offer" && (
                          <span className="font-medium text-ink">
                            Under offer
                          </span>
                        )}
                        {l.fits && (
                          <span className="inline-flex items-center gap-0.5 font-medium text-ink">
                            <Check className="size-3" /> Fits mandate
                          </span>
                        )}
                        {p.isSample && <span>Sample data</span>}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                  {assetClassLabel(p.assetClass, true)}
                </td>
                <td className={`${num} font-medium text-ink`}>
                  {formatPrice(p)}
                </td>
                <td className={`${num} font-medium text-ink`}>
                  {formatYieldOf(p)}
                  {p.yieldCalculated && (
                    <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">
                      calc.
                    </span>
                  )}
                </td>
                <td className={num}>{formatIncome(p)}</td>
                <td className={num}>
                  {formatSize(p) ?? (p.keys ? `${p.keys} keys` : "–")}
                </td>
                <td className="px-3 py-3 capitalize">{p.tenure}</td>
                {userId && (
                  <td className="relative z-10 px-3 py-2">
                    <SaveHeart
                      userId={userId}
                      propertyId={p.id}
                      name={p.name}
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
