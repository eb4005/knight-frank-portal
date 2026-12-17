import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { timeAgo } from "@/lib/format";
import { type AttentionItem, type ClientFile, METRICS, type Metric, RANGES, metricFor } from "@/lib/staff-data";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

// Advisor dashboard pieces (server components). Bars are links with their
// exact value in text, so they work with a keyboard and a screen reader.

export const PANEL = "rounded-[8px] border border-line bg-white";
const initials = (name: string) => name.split(" ").map((n) => n[0]).slice(0, 2).join("");

export function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f1efe9] text-[13px] font-medium text-ink">
      {initials(name)}
    </span>
  );
}

export function StatLink({ label, value, note, href, alert }: { label: string; value: number; note: string; href: string; alert?: boolean }) {
  return (
    <Link href={href} className="group relative block p-5 transition-colors hover:bg-[#faf9f6] focus-visible:outline-2 focus-visible:outline-crimson">
      <p className="text-[14px] text-ink">{label}</p>
      <p className={cn("mt-2 font-heading text-[34px] leading-none tabular-nums", alert && value > 0 ? "text-crimson" : "text-ink")}>{value}</p>
      <p className="mt-2 text-[12.5px] text-muted-foreground">{note}</p>
      <ArrowUpRight aria-hidden className="absolute right-4 top-4 size-4 text-muted-foreground group-hover:text-crimson" />
    </Link>
  );
}

/** "7 days / 30 days / 90 days" as links that keep the other query values. */
export function RangeTabs({ current, base, extra = {} }: { current: number; base: string; extra?: Record<string, string> }) {
  return (
    <nav aria-label="Time range" className="inline-flex rounded-[6px] bg-[#f1efe9] p-1 text-[12.5px]">
      {RANGES.map((r) => (
        <Link
          key={r}
          href={`${base}?${new URLSearchParams({ ...extra, range: String(r) })}`}
          aria-current={r === current ? "true" : undefined}
          className={cn("rounded-[4px] px-3 py-1.5", r === current ? "bg-ink text-white" : "text-ink hover:bg-white")}
          scroll={false}
        >
          {r} days
        </Link>
      ))}
    </nav>
  );
}

export function ActivityBars({ files, metric, range }: { files: ClientFile[]; metric: Metric; range: number }) {
  const def = METRICS.find((m) => m.id === metric)!;
  const rows = files.map((f) => ({ f, v: metricFor(f, metric, range) }));
  const max = Math.max(1, ...rows.map((r) => r.v));
  const window = def.kind === "range" ? `Last ${range} days` : "Current";
  return (
    <section aria-labelledby="activity-title" className={cn(PANEL, "p-6")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="activity-title" className="text-[24px] text-ink">
          Investor activity
        </h2>
        <nav aria-label="Measure" className="inline-flex rounded-[6px] bg-[#f1efe9] p-1 text-[12.5px]">
          {METRICS.map((m) => (
            <Link
              key={m.id}
              href={`/staff?${new URLSearchParams({ metric: m.id, range: String(range) })}`}
              aria-current={m.id === metric ? "true" : undefined}
              scroll={false}
              className={cn("rounded-[4px] px-3 py-1.5", m.id === metric ? "bg-ink text-white" : "text-ink hover:bg-white")}
            >
              {m.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="mt-4 text-[13px] text-muted-foreground">
        {def.note} · {window}
      </p>
      <ul data-activity-bars className="mt-3 space-y-3">
        {rows.map(({ f, v }) => (
          <li key={f.client.id}>
            <Link
              href={`/staff/clients/${f.client.id}`}
              aria-label={`${f.client.name}: ${v} ${def.label.toLowerCase()}, ${window.toLowerCase()}. Open profile`}
              className="group grid grid-cols-[150px_1fr_40px] items-center gap-4 text-[14px] text-ink"
            >
              <span className="truncate group-hover:text-crimson">{f.client.name}</span>
              <span className="h-3 overflow-hidden rounded-[2px] bg-[#f1efe9]">
                <span
                  className="block h-full rounded-[2px] bg-[#3e5a62] transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${(v / max) * 100}%` }}
                />
              </span>
              <span className="text-right tabular-nums">{v}</span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.every((r) => r.v === 0) && <p className="mt-3 text-[13px] text-muted-foreground">Nothing recorded in this period.</p>}
      <p className="mt-4 text-[13px] text-muted-foreground">Select an investor to open their profile →</p>
    </section>
  );
}

export function AttentionList({ items, limit = 6 }: { items: AttentionItem[]; limit?: number }) {
  return (
    <section aria-labelledby="attention-title" className={cn(PANEL, "p-6")}>
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <h2 id="attention-title" className="text-[24px] text-ink">
          Needs attention
        </h2>
        <span className={cn("rounded-[4px] px-2 py-0.5 text-[12px]", items.length ? "bg-crimson/10 text-crimson" : "bg-warm text-muted-foreground")}>
          {items.length ? `${items.length} open` : "All clear"}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-[14px] text-muted-foreground">Nothing waiting: no meeting requests, unanswered enquiries, meetings this week or recent mandate changes.</p>
      ) : (
        <ul data-attention className="divide-y divide-line">
          {items.slice(0, limit).map((it, i) => (
            <li key={i}>
              <Link href={it.href} className="group flex items-center gap-4 py-4">
                <Avatar name={it.client.name} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink group-hover:text-crimson">{it.client.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {it.title} · {it.detail}
                  </span>
                </span>
                <span className="shrink-0 text-[12.5px] text-muted-foreground">{it.kind === "upcoming" ? "Upcoming" : timeAgo(it.at)}</span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-crimson" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/staff/enquiries" className="mt-2 inline-block border-b border-crimson pb-0.5 text-[13px] text-ink">
        View all enquiries →
      </Link>
    </section>
  );
}

export function InvestorTable({ files, query, action }: { files: ClientFile[]; query: string; action: string }) {
  const q = query.trim().toLowerCase();
  const shown = q
    ? files.filter((f) => [f.client.name, f.client.organisation, ...(f.client.mandate?.regions.map(regionLabel) ?? []), ...(f.client.mandate?.assetClasses.map((a) => assetClassLabel(a, true)) ?? [])].join(" ").toLowerCase().includes(q))
    : files;
  return (
    <section aria-labelledby="directory-title" className={cn(PANEL, "p-6")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="directory-title" className="text-[24px] text-ink">
          Assigned investors
        </h2>
        <form action={action} role="search">
          <input
            name="q"
            defaultValue={query}
            placeholder="Find an investor or firm"
            aria-label="Find an investor or firm"
            className="h-10 w-[240px] rounded-[6px] border border-line px-3 text-[14px] outline-none focus-visible:border-ink"
          />
        </form>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table data-directory className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            <tr className="border-b border-line">
              <th className="py-3 font-medium">Investor</th>
              <th className="py-3 font-medium">Current mandate</th>
              <th className="py-3 font-medium">Views · 7 days</th>
              <th className="py-3 font-medium">Saved</th>
              <th className="py-3 font-medium">Open enquiries</th>
              <th className="py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((f) => {
              const m = f.client.mandate;
              return (
                <tr key={f.client.id}>
                  <td className="py-4">
                    <span className="flex items-center gap-3">
                      <Avatar name={f.client.name} />
                      <span>
                        <span className="block font-medium text-ink">{f.client.name}</span>
                        <span className="block text-[13px] text-muted-foreground">{f.client.organisation}</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-4 text-ink">
                    {m ? `${m.regions.map(regionLabel).join(" & ")} · ${m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ")}` : "Not set"}
                  </td>
                  <td className="py-4 tabular-nums">{metricFor(f, "views", 7)}</td>
                  <td className="py-4 tabular-nums">{metricFor(f, "saved", 7)}</td>
                  <td className="py-4 tabular-nums">{metricFor(f, "enquiries", 7)}</td>
                  <td className="py-4 text-right">
                    <Link href={`/staff/clients/${f.client.id}`} className="border-b border-crimson pb-0.5 text-ink hover:text-crimson">
                      Profile →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="py-6 text-[14px] text-muted-foreground">No investor matches &ldquo;{query}&rdquo;.</p>}
      </div>
    </section>
  );
}
