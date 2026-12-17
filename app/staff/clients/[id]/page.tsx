import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { placeName } from "@/components/property-card";
import { MeetingCard } from "@/components/meetings/meeting-card";
import { ProposeForCallback } from "@/components/meetings/meeting-forms";
import { Avatar, PANEL } from "@/components/staff/dashboard-ui";
import { EmptyNote, EnquiryList, NdaRegister, SampleTag, SectionTitle } from "@/components/staff/staff-ui";
import { requireUser } from "@/lib/auth";
import { formatPrice, formatYieldOf, longDateTime, timeAgo } from "@/lib/format";
import { FIELD_LABEL } from "@/lib/mandate-history";
import { meetingGroup } from "@/lib/meetings";
import { getProperties } from "@/lib/properties";
import { fitsMandate, mandateScore } from "@/lib/recommend";
import { AUDIT_TYPES, auditEntries, clientFile, clientsFor, metricFor, needsAttention, propertyIndex, windowStart } from "@/lib/staff-data";
import { getStaffReview } from "@/lib/staff-review";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { cn } from "@/lib/utils";

// One investor, for their advisor, in tabs: overview, mandate and its change
// history, shortlist, activity (filterable, paged), meetings, NDAs and
// enquiries. Only the investor's assigned advisor (or an admin) can open it.

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "mandate", label: "Mandate" },
  { id: "shortlist", label: "Shortlist" },
  { id: "activity", label: "Activity" },
  { id: "meetings", label: "Meetings" },
  { id: "ndas", label: "NDAs" },
  { id: "enquiries", label: "Enquiries" },
] as const;
type Tab = (typeof TABS)[number]["id"];
const PAGE = 20;

export async function generateMetadata({ params }: PageProps<"/staff/clients/[id]">): Promise<Metadata> {
  const staff = await requireUser(["advisor", "admin"]);
  const { id } = await params;
  const client = clientsFor(staff).find((c) => c.id === id);
  return { title: `${client?.name ?? "Client"} | Knight Frank` };
}

export default async function ClientPage({ params, searchParams }: PageProps<"/staff/clients/[id]">) {
  const staff = await requireUser(["advisor", "admin"]);
  const { id } = await params;
  const sp = await searchParams;
  const client = clientsFor(staff).find((c) => c.id === id);
  if (!client) notFound();
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "overview";

  const [file, properties, live] = await Promise.all([
    getStaffReview().then((r) => clientFile(client, r)),
    propertyIndex(),
    getProperties(),
  ]);
  const c = file.client;
  const m = c.mandate;
  const seen = new Set(file.events.map((e) => e.propertyId));
  // Deals that meet every part of the client's current mandate and that they
  // haven't looked at yet: talking points for the next call. Same test as the
  // investor's "Mandate matches", minus the deals already viewed.
  const suggestions = m
    ? live
        .filter((p) => p.status === "active" && !seen.has(p.id) && fitsMandate(p, m))
        .sort((x, y) => mandateScore(y, m) - mandateScore(x, m) || (y.yield ?? 0) - (x.yield ?? 0))
        .slice(0, 4)
    : [];
  const saved = file.saved.map((pid) => properties.get(pid)).filter((p): p is Property => !!p);
  const openEnq = file.enquiries.filter((e) => !e.handledAt && !e.sample).length;
  const people = new Map([c, staff, ...(c.advisorId ? [findUserById(c.advisorId)!] : [])].filter(Boolean).map((u) => [u.id, u]));
  const counts: Partial<Record<Tab, number>> = {
    shortlist: saved.length,
    meetings: file.meetings.filter((x) => meetingGroup(x) !== "past").length,
    ndas: file.ndas.length,
    enquiries: openEnq,
  };

  return (
    <>
      <AppHeader user={staff} />
      <main className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto w-full max-w-[1320px] px-5 pb-14 pt-10 md:px-8">
          <Link href="/staff/investors" className="text-[13px] text-muted-foreground hover:text-ink">
            ← Investors
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Avatar name={c.name} />
            <div className="min-w-0">
              <h1 className="text-[32px] leading-tight text-ink md:text-[38px]">{c.name}</h1>
              <p className="text-[14px] text-muted-foreground">
                {c.title}, {c.organisation} · {c.email}
                {file.lastActive ? ` · last active ${timeAgo(file.lastActive)}` : ""}
              </p>
            </div>
          </div>

          <nav aria-label="Profile sections" className="mt-7 flex gap-1 overflow-x-auto border-b border-line text-[14px]">
            {TABS.map((t) => (
              <Link
                key={t.id}
                href={`/staff/clients/${c.id}${t.id === "overview" ? "" : `?tab=${t.id}`}`}
                aria-current={t.id === tab ? "page" : undefined}
                scroll={false}
                className={cn(
                  "-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5",
                  t.id === tab ? "border-crimson font-medium text-ink" : "border-transparent text-muted-foreground hover:text-ink",
                )}
              >
                {t.label}
                {counts[t.id] ? <span className="ml-1.5 rounded-full bg-[#f1efe9] px-1.5 text-[11px] tabular-nums">{counts[t.id]}</span> : null}
              </Link>
            ))}
          </nav>

          <div className="mt-8" data-tab={tab}>
            {tab === "overview" && (
              <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
                <div className="space-y-8">
                  <div className={cn(PANEL, "grid grid-cols-2 sm:grid-cols-4 [&>*:not(:first-child)]:border-l [&>*]:border-line")}>
                    <Mini label="Views" value={metricFor(file, "views", 7)} note="Last 7 days" />
                    <Mini label="Favourites" value={saved.length} note="Current" />
                    <Mini label="NDAs signed" value={file.ndas.length} note="Current" />
                    <Mini label="Open enquiries" value={openEnq} note="Current" alert />
                  </div>
                  <section>
                    <SectionTitle aside={<Link href={`?tab=activity`} className="border-b border-crimson text-ink">Full activity →</Link>}>Latest activity</SectionTitle>
                    <AuditList entries={auditEntries([file], properties).slice(0, 6)} />
                  </section>
                  <section>
                    <SectionTitle aside="Meets every criterion · not yet viewed">Suggest next</SectionTitle>
                    {suggestions.length ? <DealList deals={suggestions} m={m} /> : <EmptyNote>No unseen deals meet this mandate right now.</EmptyNote>}
                  </section>
                </div>
                <div className="space-y-8">
                  <section>
                    <SectionTitle>Needs attention</SectionTitle>
                    {(() => {
                      const items = needsAttention([file], properties);
                      return items.length ? (
                        <ul className={cn(PANEL, "divide-y divide-line")}>
                          {items.map((it, i) => (
                            <li key={i}>
                              <Link href={it.href} className="block px-5 py-3.5 text-[14px] hover:bg-[#faf9f6]">
                                <span className="font-medium text-ink">{it.title}</span> · <span className="text-muted-foreground">{it.detail}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyNote>Nothing waiting for this investor.</EmptyNote>
                      );
                    })()}
                  </section>
                  <section>
                    <SectionTitle aside={<Link href={`?tab=mandate`} className="border-b border-crimson text-ink">History →</Link>}>Current mandate</SectionTitle>
                    {m ? <MandateSummary m={m} /> : <EmptyNote>No mandate recorded.</EmptyNote>}
                  </section>
                </div>
              </div>
            )}

            {tab === "mandate" && (
              <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
                <section>
                  <SectionTitle aside={file.mandateHistory[0] ? `Last changed ${longDateTime(file.mandateHistory[0].at)}` : "No recorded change"}>Current mandate</SectionTitle>
                  {m ? <MandateSummary m={m} /> : <EmptyNote>No mandate recorded.</EmptyNote>}
                </section>
                <section data-mandate-history>
                  <SectionTitle>Change history</SectionTitle>
                  {file.mandateHistory.length ? (
                    <ol className="space-y-3">
                      {file.mandateHistory.map((h) => (
                        <li key={h.version} className={cn(PANEL, "p-4 text-[14px]")}>
                          <p className="text-[12.5px] text-muted-foreground">
                            Version {h.version} · {longDateTime(h.at)} · by {h.actorId === c.id ? c.name : "Knight Frank"}
                          </p>
                          <table className="mt-2 w-full text-left text-[13.5px]">
                            <thead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                              <tr>
                                <th className="py-1 font-medium">Field</th>
                                <th className="py-1 font-medium">Before</th>
                                <th className="py-1 font-medium">After</th>
                              </tr>
                            </thead>
                            <tbody>
                              {h.changes.map((x) => (
                                <tr key={x.field} className="border-t border-line">
                                  <td className="py-1.5 font-medium text-ink">{FIELD_LABEL[x.field]}</td>
                                  <td className="py-1.5 text-muted-foreground line-through">{x.before}</td>
                                  <td className="py-1.5 text-ink">{x.after}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  <p className="mt-3 text-[13px] text-muted-foreground">
                    {file.mandateHistory.length ? "Earlier changes, before history was recorded, are unknown." : "No recorded changes. Changes saved before history was added are unknown, not proof that nothing changed."}
                  </p>
                </section>
              </div>
            )}

            {tab === "shortlist" && (
              <section>
                <SectionTitle aside="From recorded saves and removals on this browser">Current shortlist</SectionTitle>
                {saved.length ? <DealList deals={saved} m={m} /> : <EmptyNote>No favourites recorded.</EmptyNote>}
              </section>
            )}

            {tab === "activity" && <ActivityTab file={file} properties={properties} sp={sp} />}

            {tab === "meetings" && (
              <section>
                <SectionTitle>Meetings</SectionTitle>
                {file.meetings.length ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {[...file.meetings].sort((a, b) => b.start.localeCompare(a.start)).map((x) => (
                      <MeetingCard key={x.id} m={x} viewer={staff} people={people} property={x.propertyId ? properties.get(x.propertyId) : undefined} showInvestor={false} />
                    ))}
                  </div>
                ) : (
                  <EmptyNote>No meeting requests recorded.</EmptyNote>
                )}
              </section>
            )}

            {tab === "ndas" && (
              <section>
                <SectionTitle>NDAs</SectionTitle>
                <NdaRegister ndas={file.ndas.map((n) => ({ ...n, client: c }))} properties={properties} showClient={false} />
              </section>
            )}

            {tab === "enquiries" && (
              <section>
                <SectionTitle>Enquiries</SectionTitle>
                <EnquiryList
                  enquiries={file.enquiries.map((e) => ({ ...e, client: c }))}
                  properties={properties}
                  showClient={false}
                  empty="No enquiries from this investor yet."
                  extra={(e) => {
                    const linked = file.meetings.find((x) => x.enquiryRef === e.ref);
                    if (linked) return <p className="text-[13px] text-muted-foreground">Time proposed: meeting {linked.id}.</p>;
                    const wantsCall = e.topics.includes("call") || e.topics.includes("viewing");
                    if (!wantsCall || e.sample || e.handledAt || staff.role !== "advisor") return null;
                    return <ProposeForCallback investorId={c.id} enquiryRef={e.ref} firstName={c.name.split(" ")[0]} />;
                  }}
                />
              </section>
            )}
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}

/** Activity tab: event type and period filters, 20 per page, newest first. */
function ActivityTab({ file, properties, sp }: { file: Awaited<ReturnType<typeof clientFile>>; properties: Map<string, Property>; sp: Record<string, string | string[] | undefined> }) {
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const type = AUDIT_TYPES.some((t) => t.id === str("type")) ? str("type") : "";
  const range = ["7", "30", "90"].includes(str("range")) ? str("range") : "all";
  const since = windowStart(range);
  const all = auditEntries([file], properties).filter((e) => (!type || e.type === type) && Date.parse(e.at) >= since);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(str("page")) || 1));
  const href = (patch: Record<string, string>) =>
    `?${new URLSearchParams(Object.entries({ tab: "activity", type, range, ...patch }).filter(([, v]) => v && v !== "all"))}`;
  const chip = (active: boolean) => cn("rounded-[4px] px-2.5 py-1", active ? "bg-ink text-white" : "border border-line bg-white text-ink hover:border-ink");
  return (
    <section>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <Link href={href({ type: "", page: "" })} className={chip(!type)} scroll={false}>All events</Link>
        {AUDIT_TYPES.map((t) => (
          <Link key={t.id} href={href({ type: t.id, page: "" })} className={chip(type === t.id)} scroll={false}>
            {t.label}
          </Link>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        {(["7", "30", "90", "all"] as const).map((r) => (
          <Link key={r} href={href({ range: r, page: "" })} className={chip(range === r)} scroll={false}>
            {r === "all" ? "All recorded" : `${r} days`}
          </Link>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-muted-foreground" data-activity-count>
        {all.length} {all.length === 1 ? "event" : "events"} · only records held on this browser
      </p>
      <div className="mt-3">
        <AuditList entries={all.slice((page - 1) * PAGE, page * PAGE)} />
      </div>
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-[13px]">
          {page > 1 ? <Link href={href({ page: String(page - 1) })} className="border-b border-crimson text-ink">← Newer</Link> : <span />}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? <Link href={href({ page: String(page + 1) })} className="border-b border-crimson text-ink">Older →</Link> : <span />}
        </nav>
      )}
    </section>
  );
}

function AuditList({ entries }: { entries: ReturnType<typeof auditEntries> }) {
  if (!entries.length) return <EmptyNote>No recorded events.</EmptyNote>;
  return (
    <ol data-feed className={cn(PANEL, "divide-y divide-line")}>
      {entries.map((e) => (
        <li key={e.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-3 text-[14px]">
          <time dateTime={e.at} className="w-[180px] shrink-0 text-[12.5px] tabular-nums text-muted-foreground">
            {longDateTime(e.at)}
          </time>
          <span className="min-w-0 flex-1 text-ink">
            {e.href ? <Link href={e.href} className="hover:text-crimson hover:underline">{e.text}</Link> : e.text}
            {e.sample && <SampleTag />}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Mini({ label, value, note, alert }: { label: string; value: number; note: string; alert?: boolean }) {
  return (
    <div className="p-5">
      <p className="text-[13px] text-ink">{label}</p>
      <p className={cn("mt-1.5 font-heading text-[30px] leading-none tabular-nums", alert && value > 0 ? "text-crimson" : "text-ink")}>{value}</p>
      <p className="mt-1.5 text-[12px] text-muted-foreground">{note}</p>
    </div>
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
    <dl data-mandate className={cn(PANEL, "divide-y divide-line text-sm")}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 px-5 py-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Deals with their own photo (staff may see every listing). */
function DealList({ deals, m }: { deals: Property[]; m?: Mandate }) {
  return (
    <ul className={cn(PANEL, "divide-y divide-line")}>
      {deals.map((p) => (
        <li key={p.id} className="flex items-center gap-4 px-4 py-3">
          <span className="relative size-14 shrink-0 overflow-hidden rounded-[6px] bg-warm">
            <Image src={p.images[0]} alt="" fill sizes="56px" className="object-cover" />
          </span>
          <span className="min-w-0">
            <Link href={`/property/${p.id}`} className="text-sm font-medium text-ink hover:text-crimson">
              {p.confidential && <Lock className="mr-1 inline size-3.5 text-crimson" aria-label="Off-market" />}
              {p.name}
            </Link>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {placeName(p)} · {formatPrice(p)} · {formatYieldOf(p)}
              {m && fitsMandate(p, m) ? " · meets mandate" : ""}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
