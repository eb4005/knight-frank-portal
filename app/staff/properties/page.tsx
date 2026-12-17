import { Lock, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListingControls } from "@/components/admin/listing-controls";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { placeName } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getCatalogue } from "@/lib/catalogue";
import { formatPrice, formatYieldOf } from "@/lib/format";
import { getAllProperties } from "@/lib/properties";
import { ASSET_CLASSES, assetClassLabel, REGIONS, regionLabel } from "@/lib/taxonomy";

export const metadata: Metadata = { title: "Manage properties | Knight Frank" };

// Admin: every listing, with its status (active / under offer / archived) and
// whether it is off-market (NDA required). Changes apply straight away.
export default async function ManageProperties({ searchParams }: PageProps<"/staff/properties">) {
  const user = await requireUser(["admin"]);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim().toLowerCase();
  const status = one(sp.status);
  const region = one(sp.region);
  const asset = one(sp.asset);

  const [all, { added, overrides }] = await Promise.all([getAllProperties(), getCatalogue()]);
  const addedIds = new Set(added.map((p) => p.id));
  const rows = all.filter(
    (p) =>
      (!q || `${p.name} ${p.city} ${p.country} ${p.subType} ${p.tenants ?? ""}`.toLowerCase().includes(q)) &&
      (!status || p.status === status) &&
      (!region || p.region === region) &&
      (!asset || p.assetClass === asset),
  );
  const edited = Object.keys(overrides).length;
  const select = "h-9 rounded-lg border bg-white px-2 text-sm text-ink outline-none focus-visible:border-ink";

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/staff", label: "Overview" }, { label: "Manage properties" }]} />
      <main className="flex-1 bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro
            eyebrow="Admin"
            title="Manage properties"
            actions={
              <Button asChild size="lg" className="px-4">
                <Link href="/staff/properties/new">
                  <Plus /> Add property
                </Link>
              </Button>
            }
          >
            {all.length} listings · {added.length} added here · {edited} edited. Archived listings are hidden
            from investors; off-market listings need an NDA. Prototype: changes are kept in this browser.
          </PageIntro>

          <form className="mt-10 flex flex-wrap items-center gap-2" role="search">
            <div className="relative min-w-60 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                name="q"
                defaultValue={q}
                placeholder="Name, city, tenant…"
                aria-label="Search listings"
                className="h-9 w-full rounded-lg border bg-white pl-9 pr-3 text-sm outline-none focus-visible:border-ink"
              />
            </div>
            <select name="region" defaultValue={region} aria-label="Region" className={select}>
              <option value="">All regions</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <select name="asset" defaultValue={asset} aria-label="Asset class" className={select}>
              <option value="">All assets</option>
              {ASSET_CLASSES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.short}
                </option>
              ))}
            </select>
            <select name="status" defaultValue={status} aria-label="Status" className={select}>
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="under-offer">Under offer</option>
              <option value="archived">Archived</option>
            </select>
            <Button type="submit" variant="outline" size="lg" className="px-4">
              Filter
            </Button>
          </form>

          <p className="mt-4 text-xs text-muted-foreground" aria-live="polite">
            Showing {rows.length} of {all.length}
          </p>
          <div className="relative mt-3 overflow-x-auto rounded-panel border border-line">
            <table className="w-full min-w-[860px] text-left text-sm" data-listings>
              <thead className="bg-warm-2 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Listing</th>
                  <th className="px-5 py-3 font-medium">Market</th>
                  <th className="px-5 py-3 text-right font-medium">Price</th>
                  <th className="px-5 py-3 text-right font-medium">Yield</th>
                  <th className="px-5 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => (
                  <tr key={p.id} data-id={p.id} className={p.status === "archived" ? "bg-warm-2/50 text-muted-foreground" : ""}>
                    <td className="px-5 py-3.5">
                      <Link href={`/property/${p.id}`} className="font-medium text-ink hover:text-crimson">
                        {p.confidential && <Lock className="mr-1 inline size-3.5 text-crimson" aria-label="Off-market" />}
                        {p.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {placeName(p)}
                        {addedIds.has(p.id) ? " · Added by admin" : p.isSample ? " · Illustrative" : " · KF tracker"}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted-foreground">
                      {regionLabel(p.region)} · {assetClassLabel(p.assetClass, true)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">{formatPrice(p)}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums">{formatYieldOf(p)}</td>
                    <td className="px-5 py-3.5">
                      <ListingControls
                        key={`${p.status}-${p.confidential}`}
                        id={p.id}
                        name={p.name}
                        status={p.status}
                        confidential={p.confidential}
                        added={addedIds.has(p.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="px-5 py-8 text-center text-sm text-muted-foreground">No listings match.</p>}
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
