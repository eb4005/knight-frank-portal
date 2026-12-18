import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { ActivityChart } from "@/components/admin/activity-chart";
import { InvestorDirectory } from "@/components/admin/investor-directory";
import { adminActivity, type Attention, adminAttention, investorSummaries } from "@/lib/admin/overview";
import { getCatalogue } from "@/lib/catalogue";
import { greeting } from "@/lib/format";
import { meetingGroup } from "@/lib/meetings";
import { type ClientFile, type Metric, metricFor, type RangeDays } from "@/lib/staff-data";
import type { Property, User } from "@/lib/types";

const BUTTON = "inline-flex h-10 items-center gap-2 rounded-[5px] border px-4 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

// The admin's home: listings and investors at a glance, recorded activity, what
// needs attention, and the investor directory. (Advisors have their own page.)
export async function AdminOverview({
  user,
  files,
  properties,
  metric,
  range,
  query,
}: {
  user: User;
  files: ClientFile[];
  properties: Map<string, Property>;
  metric: Metric;
  range: RangeDays;
  query: string;
}) {
  const { added } = await getCatalogue();
  const all = [...properties.values()];
  const live = all.filter((p) => p.status !== "archived");
  const sum = (count: (f: ClientFile) => number) => files.reduce((s, f) => s + count(f), 0);
  const activity = adminActivity(files);
  const attention = adminAttention(files, properties);

  const main = [
    { label: "Live listings", value: live.length, href: "/staff/properties" },
    { label: "Off-market", value: live.filter((p) => p.confidential).length, href: "/portal?access=nda" },
    { label: "Investors", value: files.length, href: "/staff/investors" },
    { label: "Open enquiries", value: sum((f) => metricFor(f, "enquiries", 7)), href: "/staff/enquiries?status=open" },
  ];
  const more = [
    { label: "NDA confirmations", value: sum((f) => f.ndas.filter((n) => !n.confirmedAt).length), href: "/staff/enquiries#ndas" },
    { label: "Property views, 7 days", value: sum((f) => metricFor(f, "views", 7)), href: "/staff/audit?type=view&range=7" },
    { label: "Upcoming meetings", value: sum((f) => f.meetings.filter((m) => meetingGroup(m) === "upcoming").length), href: "/staff/meetings" },
    { label: "Under offer", value: live.filter((p) => p.status === "under-offer").length, href: "/staff/properties?status=under-offer" },
    { label: "Added by admin", value: added.length, href: "/staff/properties" },
    { label: "Archived", value: all.length - live.length, href: "/staff/properties?status=archived" },
  ];

  return (
    <div data-admin-overview className="mx-auto w-full max-w-[1320px] px-5 pb-16 pt-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Knight Frank / Administration</p>
          <h1 className="mt-2 text-[34px] leading-tight text-ink md:text-[40px]">
            {greeting()}, {user.name.split(" ")[0]}.
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/staff/properties" className={`${BUTTON} border-line bg-white text-ink hover:border-ink`}>
            Manage properties
          </Link>
          <Link href="/staff/properties/new" className={`${BUTTON} border-crimson bg-crimson font-medium text-white hover:bg-crimson-dark`}>
            <Plus aria-hidden className="size-4" /> Add property
          </Link>
        </div>
      </div>

      <section aria-label="Totals" className="mt-8 border-y border-line">
        <ul data-admin-totals className="grid grid-cols-2 lg:grid-cols-4">
          {main.map((s, i) => (
            <li key={s.label} className={CELL[i]}>
              <Link href={s.href} className="group block py-5 focus-visible:outline-2 focus-visible:outline-crimson">
                <span className="block font-heading text-[34px] leading-none text-[#103b2e]">{s.value}</span>
                <span className="mt-2 flex items-center justify-between gap-2 text-[13px] text-muted-foreground transition-colors group-hover:text-ink">
                  {s.label} <ArrowUpRight aria-hidden className="size-3.5 transition-colors group-hover:text-crimson" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <ul data-admin-totals className="flex flex-wrap gap-x-7 gap-y-2 border-t border-line py-3.5 text-[13px]">
          {more.map((s) => (
            <li key={s.label}>
              <Link href={s.href} className="text-muted-foreground transition-colors hover:text-crimson">
                {s.label} <span className="ml-1 font-medium text-ink">{s.value}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-7 grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <ActivityChart data={activity} initialMetric={metric} initialRange={range} />
        <NeedsAttention items={attention} recorded={activity.since != null} />
      </div>

      <InvestorDirectory investors={investorSummaries(files, properties)} initialQuery={query} />
    </div>
  );
}

// Dividers: two columns on small screens, four from 1024px.
const CELL = [
  "pr-4 lg:pr-6",
  "border-l border-line pl-4 lg:px-6",
  "border-line pr-4 max-lg:border-t lg:border-l lg:px-6",
  "border-l border-line pl-4 max-lg:border-t lg:pl-6",
];

function NeedsAttention({ items, recorded, limit = 5 }: { items: Attention[]; recorded: boolean; limit?: number }) {
  return (
    <section aria-labelledby="admin-attention" className="flex flex-col rounded-[6px] border border-line bg-white p-6">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <h2 id="admin-attention" className="text-[24px] text-ink">
          Needs attention
        </h2>
        {items.length > 0 && <span className="rounded-[4px] bg-crimson/10 px-2 py-0.5 text-[12.5px] text-crimson">{items.length} open</span>}
      </div>
      {items.length ? (
        <ul data-attention className="flex-1 divide-y divide-line">
          {items.slice(0, limit).map((it, i) => (
            <li key={i}>
              <Link href={it.href} className="group flex items-center gap-4 py-4 focus-visible:outline-2 focus-visible:outline-crimson">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-ink transition-colors group-hover:text-crimson">{it.title}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {it.name} · {it.detail}
                  </span>
                </span>
                <span className="max-w-[110px] shrink-0 text-right text-[12.5px] text-muted-foreground">{it.when}</span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-crimson" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex-1 py-6 text-[14px] leading-relaxed text-muted-foreground">
          {recorded
            ? "All clear: no meeting requests, unanswered enquiries, NDAs to confirm, meetings this week or recent mandate changes."
            : "Nothing has been recorded on this browser yet. Meeting requests, enquiries and NDAs to confirm will appear here."}
        </p>
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-[14px]">
        {items.length > limit && <span className="text-muted-foreground">{items.length - limit} more in:</span>}
        {[
          ["/staff/enquiries", "Enquiries and NDAs"],
          ["/staff/meetings", "Meetings"],
          ["/staff/audit", "Audit log"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="border-b border-crimson pb-0.5 text-ink transition-colors hover:text-crimson">
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
