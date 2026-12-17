"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { withCurrentView } from "@/lib/portal-view";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";

export type Crumb = { href?: string; label: string };

/**
 * The thin bar under the header on inner pages: breadcrumbs on the left and a
 * "Jump to" region + asset class switcher on the right, so an investor can go
 * from any page straight to, say, Europe · Hotels.
 */
export function PageBar({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <div className="border-b border-line bg-warm-2">
      <div className="mx-auto flex min-h-12 max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-2 md:px-8 xl:px-12">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3" aria-hidden />}
              {c.href ? (
                <Link href={c.href} className="underline-offset-4 hover:text-ink hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink">
                  {c.label}
                </span>
              )}
            </span>
          ))}
        </nav>
        <MarketSwitcher />
      </div>
    </div>
  );
}

function MarketSwitcher() {
  const router = useRouter();
  const [region, setRegion] = useState("");
  const [asset, setAsset] = useState("");
  const go = () => {
    const q = new URLSearchParams();
    if (region) q.set("region", region);
    if (asset) q.set("asset", asset);
    router.push(withCurrentView(`/portal${q.size ? `?${q}` : ""}`));
  };
  const select =
    "h-8 rounded-lg border bg-white px-2 text-xs text-ink outline-none focus-visible:border-ink";
  return (
    <form
      className="hidden items-center gap-2 sm:flex"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <span className="text-xs text-muted-foreground">Jump to</span>
      <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)} className={select}>
        <option value="">All regions</option>
        {REGIONS.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
      <select aria-label="Asset class" value={asset} onChange={(e) => setAsset(e.target.value)} className={select}>
        <option value="">All asset classes</option>
        {ASSET_CLASSES.map((a) => (
          <option key={a.id} value={a.id}>
            {a.short}
          </option>
        ))}
      </select>
      <button type="submit" className="h-8 rounded-lg bg-crimson px-3 text-xs font-medium text-white hover:bg-crimson-dark">
        Go
      </button>
    </form>
  );
}
