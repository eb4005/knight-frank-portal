import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { AdvisorRequestActions } from "@/components/meetings/meeting-forms";
import { ActivityBars, AttentionList, InvestorTable, PANEL, StatLink } from "@/components/staff/dashboard-ui";
import { Stat } from "@/components/staff/staff-ui";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getCatalogue } from "@/lib/catalogue";
import { shortDate } from "@/lib/format";
import { meetingGroup } from "@/lib/meetings";
import { getAllProperties } from "@/lib/properties";
import { ROLE_LABEL } from "@/lib/roles";
import { clientFiles, earliestRecord, METRICS, type Metric, metricFor, needsAttention, parseRange, propertyIndex } from "@/lib/staff-data";
import { ASSET_CLASS_IMAGE, assetClassLabel } from "@/lib/taxonomy";
import { bothZones } from "@/lib/time";
import { cn } from "@/lib/utils";

// Staff home (advisor + admin). A featured meeting request when one is waiting,
// current totals, activity by investor over 7/30/90 days, what needs attention,
// and the investor directory. Everything is worked out from recorded records
// (the "Sample" examples are shown in feeds but never counted).
export default async function StaffHome({ searchParams }: PageProps<"/staff">) {
  const user = await requireUser(["advisor", "admin"]);
  const admin = user.role === "admin";
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const metric = (METRICS.some((m) => m.id === sp.metric) ? sp.metric : "views") as Metric;
  const query = typeof sp.q === "string" ? sp.q : "";
  const [files, properties] = await Promise.all([clientFiles(user), propertyIndex()]);

  const open = files.reduce((s, f) => s + metricFor(f, "enquiries", range), 0);
  const toConfirm = files.reduce((s, f) => s + f.ndas.filter((n) => !n.confirmedAt).length, 0);
  const views7 = files.reduce((s, f) => s + metricFor(f, "views", 7), 0);
  const attention = needsAttention(files, properties);
  const featured = files
    .flatMap((f) => f.meetings.filter((m) => meetingGroup(m) === "pending").map((m) => ({ m, client: f.client })))
    .sort((a, b) => a.m.createdAt.localeCompare(b.m.createdAt))[0];
  const since = earliestRecord(files);
  const first = user.name.split(" ")[0];

  return (
    <>
      <AppHeader user={user} />
      <main className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto w-full max-w-[1320px] px-5 pb-14 pt-10 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Knight Frank / {ROLE_LABEL[user.role]}</p>
              <h1 className="mt-2 text-[36px] leading-tight text-ink md:text-[42px]">{admin ? "Platform overview" : `Welcome back, ${first}.`}</h1>
            </div>
            {admin ? (
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="lg" className="px-4">
                  <Link href="/staff/properties">Manage properties</Link>
                </Button>
                <Button asChild size="lg" className="px-4">
                  <Link href="/staff/properties/new">
                    <Plus /> Add property
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                {since ? `Recorded on this browser since ${shortDate(since)}` : "No activity recorded on this browser yet"}
              </p>
            )}
          </div>

          {admin && <PlatformSummary />}

          {/* ── Featured meeting request ── */}
          {featured && (() => {
            const p = featured.m.propertyId ? properties.get(featured.m.propertyId) : undefined;
            const image = p ? (p.confidential ? ASSET_CLASS_IMAGE[p.assetClass] : p.images[0]) : undefined;
            const title = p ? (p.confidential ? "Off-market opportunity" : p.name) : "General call";
            return (
              <section data-featured-meeting aria-label="Meeting request" className={cn(PANEL, "mt-8 grid overflow-hidden md:grid-cols-[minmax(0,560px)_1fr]")}>
                <div className="relative min-h-[220px] bg-[#103b2e]">
                  {image && <Image src={image} alt={p?.confidential ? `Illustrative ${assetClassLabel(p.assetClass, true)} image` : title} fill sizes="560px" className="object-cover" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <div className="absolute inset-x-6 bottom-6 text-white">
                    {p && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/80">{p.confidential ? assetClassLabel(p.assetClass, true) : `${p.city} / ${assetClassLabel(p.assetClass, true)}`}</p>}
                    <p className="mt-1 font-heading text-[28px] leading-tight">{title}</p>
                    {image && (
                      <a href={image} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[13px] font-medium underline-offset-4 hover:underline">
                        View photograph ↗<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </div>
                <div className="p-6 md:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Meeting request · {featured.m.durationMin} min {featured.m.topic === "viewing" ? "viewing" : "call"}
                    </p>
                    <span className="rounded-[4px] bg-[#fbf1e6] px-2.5 py-1 text-[12px] text-[#8a5a1c]">Awaiting {first}</span>
                  </div>
                  <p className="mt-3 font-heading text-[26px] text-ink">{featured.client.name}</p>
                  <p className="text-[13px] text-muted-foreground">{featured.client.organisation}</p>
                  <p className="mt-3 text-[15px] font-medium tabular-nums text-ink">{bothZones(featured.m.start, featured.m.tz)}</p>
                  {featured.m.log[0]?.message && <p className="mt-2 text-[14px] text-muted-foreground">&ldquo;{featured.m.log[0].message}&rdquo;</p>}
                  <div className="mt-5">
                    {user.role === "advisor" && user.id === featured.m.advisorId ? (
                      <AdvisorRequestActions investorId={featured.client.id} id={featured.m.id} version={featured.m.version} firstName={featured.client.name.split(" ")[0]} />
                    ) : (
                      <p className="text-[13px] text-muted-foreground">Waiting for the assigned advisor.</p>
                    )}
                  </div>
                  <Link href="/staff/meetings" className="mt-4 inline-block border-b border-crimson pb-0.5 text-[13px] text-ink">
                    All meetings →
                  </Link>
                </div>
              </section>
            );
          })()}

          {/* ── Current totals ── */}
          <section aria-label="Totals" className={cn(PANEL, "mt-6 grid grid-cols-2 divide-line max-lg:[&>*:nth-child(n+3)]:border-t lg:grid-cols-4 [&>*:not(:first-child)]:border-l")}>
            <StatLink label={admin ? "Investors" : "Assigned investors"} value={files.length} note="View directory" href="/staff/investors" />
            <StatLink label="Open enquiries" value={open} note="Awaiting follow-up" href="/staff/enquiries?status=open" alert />
            <StatLink label="NDA confirmations" value={toConfirm} note="Pending review" href="/staff/enquiries#ndas" alert />
            <StatLink label="Property views" value={views7} note="Last 7 days" href="/staff/audit?type=view&range=7" />
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <ActivityBars files={files} metric={metric} range={range} />
              <nav aria-label="Time range" className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
                Period:
                {[7, 30, 90].map((r) => (
                  <Link
                    key={r}
                    href={`/staff?${new URLSearchParams({ metric, range: String(r) })}`}
                    scroll={false}
                    aria-current={r === range ? "true" : undefined}
                    className={cn("whitespace-nowrap rounded-[4px] px-2.5 py-1", r === range ? "bg-ink text-white" : "border border-line bg-white text-ink hover:border-ink")}
                  >
                    {r} days
                  </Link>
                ))}
                <span className="basis-full sm:ml-1 sm:basis-auto">· Only records held on this browser; earlier history is unknown.</span>
              </nav>
            </div>
            <AttentionList items={attention} />
          </div>

          <div className="mt-6">
            <InvestorTable files={files} query={query} action="/staff" />
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}

/** Admin only: the state of the listings. */
async function PlatformSummary() {
  const [all, { added }] = await Promise.all([getAllProperties(), getCatalogue()]);
  const live = all.filter((p) => p.status !== "archived");
  return (
    <section aria-label="Listings" className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Live listings" value={live.length} note={`${live.filter((p) => p.status === "under-offer").length} under offer`} />
      <Stat label="Off-market" value={live.filter((p) => p.confidential).length} note="NDA required" />
      <Stat label="Added by admin" value={added.length} note="Through Add property" />
      <Stat label="Archived" value={all.length - live.length} note="Hidden from investors" />
    </section>
  );
}
