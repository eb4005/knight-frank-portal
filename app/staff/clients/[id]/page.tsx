import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { placeName } from "@/components/property-card";
import {
  ActivityFeed,
  EmptyNote,
  EnquiryList,
  NdaRegister,
  SectionTitle,
  Stat,
} from "@/components/staff/staff-ui";
import { requireUser } from "@/lib/auth";
import { formatPrice, formatYieldOf, timeAgo } from "@/lib/format";
import { getProperties } from "@/lib/properties";
import { fitsMandate, recommend } from "@/lib/recommend";
import { buildFeed, clientFile, clientsFor, propertyIndex } from "@/lib/staff-data";
import { getStaffReview } from "@/lib/staff-review";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";

// One client, for their advisor: mandate, enquiries, NDAs, shortlist, full
// activity, and deals that fit the mandate to suggest next.

export async function generateMetadata({ params }: PageProps<"/staff/clients/[id]">): Promise<Metadata> {
  const staff = await requireUser(["advisor", "admin"]);
  const { id } = await params;
  const client = clientsFor(staff).find((c) => c.id === id);
  return { title: `${client?.name ?? "Client"} | Knight Frank` };
}

export default async function ClientPage({ params }: PageProps<"/staff/clients/[id]">) {
  const staff = await requireUser(["advisor", "admin"]);
  const { id } = await params;
  const client = clientsFor(staff).find((c) => c.id === id);
  if (!client) notFound();

  const [file, properties, live] = await Promise.all([
    getStaffReview().then((r) => clientFile(client, r)),
    propertyIndex(),
    getProperties(),
  ]);
  const m = client.mandate;
  const seen = new Set(file.events.map((e) => e.propertyId));
  // Deals that fit the mandate and the client hasn't looked at yet: talking points for the next call.
  const suggestions = m ? recommend(live.filter((p) => !seen.has(p.id)), m, 4) : [];
  const saved = file.saved.map((pid) => properties.get(pid)).filter((p): p is Property => !!p);
  const open = file.enquiries.filter((e) => !e.handledAt).length;

  return (
    <>
      <AppHeader user={staff} />
      <PageBar crumbs={[{ href: "/staff", label: staff.role === "admin" ? "Overview" : "Clients" }, { label: client.name }]} />
      <main className="flex-1 bg-warm-2/40">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro eyebrow={client.organisation} title={client.name}>
            {client.title} · {client.email}
            {file.lastActive ? ` · last active ${timeAgo(file.lastActive)}` : ""}
          </PageIntro>

          <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Deal views" value={file.viewsThisWeek} note="Last 7 days" />
            <Stat label="Shortlisted" value={saved.length} />
            <Stat label="NDAs signed" value={file.ndas.length} />
            <Stat label="Open enquiries" value={open} alert={open > 0} />
          </div>

          <div className="mt-12 grid gap-12 lg:grid-cols-3 lg:gap-10">
            <div className="space-y-12 lg:col-span-2">
              <section>
                <SectionTitle>Enquiries</SectionTitle>
                <EnquiryList
                  enquiries={file.enquiries.map((e) => ({ ...e, client }))}
                  properties={properties}
                  showClient={false}
                  empty="No enquiries from this client yet."
                />
              </section>
              <section>
                <SectionTitle aside="Newest first">Activity</SectionTitle>
                <ActivityFeed
                  items={buildFeed([file], 60)}
                  properties={properties}
                  showClient={false}
                  empty="No activity yet."
                />
              </section>
            </div>

            <div className="space-y-12">
              <section>
                <SectionTitle>Mandate</SectionTitle>
                {m ? <MandateSummary m={m} /> : <EmptyNote>No mandate recorded.</EmptyNote>}
              </section>

              <section>
                <SectionTitle>Shortlist</SectionTitle>
                {saved.length ? (
                  <DealList deals={saved} m={m} />
                ) : (
                  <EmptyNote>Nothing shortlisted yet.</EmptyNote>
                )}
              </section>

              <section>
                <SectionTitle>NDAs</SectionTitle>
                <NdaRegister
                  ndas={file.ndas.map((n) => ({ ...n, client }))}
                  properties={properties}
                  showClient={false}
                />
              </section>

              <section>
                <SectionTitle aside="Not yet viewed">Suggest next</SectionTitle>
                {suggestions.length ? (
                  <DealList deals={suggestions} m={m} />
                ) : (
                  <EmptyNote>No unseen deals match this mandate right now.</EmptyNote>
                )}
              </section>
            </div>
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}

function MandateSummary({ m }: { m: Mandate }) {
  const size =
    m.dealSizeMin != null || m.dealSizeMax != null
      ? `${m.currency} ${m.dealSizeMin ?? 0}–${m.dealSizeMax ?? "any"}m`
      : "Any size";
  const rows: [string, string][] = [
    ["Regions", m.regions.map(regionLabel).join(", ") || "Any"],
    ["Asset classes", m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") || "Any"],
    ["Deal size", size],
    ["Target yield", m.minYield != null ? `${m.minYield}% or more` : "Not set"],
    ["Tenure", m.freeholdOnly ? "Freehold only" : "Freehold or leasehold"],
    ...(m.strategy ? [["Strategy", m.strategy] as [string, string]] : []),
  ];
  return (
    <dl className="divide-y divide-line rounded-panel border border-line bg-white text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 px-5 py-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DealList({ deals, m }: { deals: Property[]; m?: Mandate }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {deals.map((p) => (
        <li key={p.id} className="px-5 py-3.5">
          <Link href={`/property/${p.id}`} className="text-sm font-medium text-ink hover:text-crimson">
            {p.confidential && <Lock className="mr-1 inline size-3.5 text-crimson" aria-label="Off-market" />}
            {p.name}
          </Link>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {placeName(p)} · {formatPrice(p)} · {formatYieldOf(p)}
            {m && fitsMandate(p, m) ? " · fits mandate" : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
