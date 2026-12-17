import type { Metadata } from "next";
import Link from "next/link";
import { SampleTag } from "@/components/staff/staff-ui";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireUser } from "@/lib/auth";
import { longDateTime } from "@/lib/format";
import { AUDIT_TYPES, auditEntries, clientFiles, propertyIndex, windowStart } from "@/lib/staff-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log | Knight Frank" };
const PAGE = 25;
const RANGES = ["7", "30", "90", "all"] as const;

// The complete record of investor activity, filterable by investor, type and
// period, 25 per page. Only assigned investors are included.
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(["advisor", "admin"]);
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [files, properties] = await Promise.all([clientFiles(user), propertyIndex()]);
  const investor = files.some((f) => f.client.id === str("investor")) ? str("investor") : "";
  const type = AUDIT_TYPES.some((t) => t.id === str("type")) ? str("type") : "";
  const range = (RANGES as readonly string[]).includes(str("range")) ? str("range") : "all";
  const since = windowStart(range);
  const all = auditEntries(files, properties).filter(
    (e) => (!investor || e.client.id === investor) && (!type || e.type === type) && Date.parse(e.at) >= since,
  );
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(str("page")) || 1));
  const shown = all.slice((page - 1) * PAGE, page * PAGE);
  const q = (patch: Record<string, string>) => `/staff/audit?${new URLSearchParams(Object.entries({ investor, type, range, ...patch }).filter(([, v]) => v && v !== "all"))}`;
  const select = "h-10 rounded-[6px] border border-line bg-white px-3 text-[14px] text-ink";

  return (
    <StaffShell user={user} title="Audit log" intro="Everything recorded for your investors, newest first. Records come from this browser; anything before the first record is unknown, not proof that nothing happened.">
      <form className="flex flex-wrap items-end gap-3" action="/staff/audit">
        <label className="text-[13px] text-muted-foreground">
          Investor
          <select name="investor" defaultValue={investor} className={cn(select, "mt-1 block")}>
            <option value="">All investors</option>
            {files.map((f) => (
              <option key={f.client.id} value={f.client.id}>
                {f.client.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[13px] text-muted-foreground">
          Event
          <select name="type" defaultValue={type} className={cn(select, "mt-1 block")}>
            <option value="">All events</option>
            {AUDIT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[13px] text-muted-foreground">
          Period
          <select name="range" defaultValue={range} className={cn(select, "mt-1 block")}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All recorded</option>
          </select>
        </label>
        <button type="submit" className="h-10 rounded-[5px] bg-ink px-4 text-[13.5px] font-medium text-white">
          Apply
        </button>
        <p className="ml-auto text-[13px] text-muted-foreground" data-audit-count>
          {all.length} {all.length === 1 ? "event" : "events"}
        </p>
      </form>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-[8px] border border-dashed border-border px-5 py-6 text-[14px] text-muted-foreground">No recorded events for these filters.</p>
      ) : (
        <ol data-audit className="mt-6 divide-y divide-line rounded-[8px] border border-line bg-white">
          {shown.map((e) => (
            <li key={e.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3.5 text-[14px]">
              <time dateTime={e.at} className="w-[190px] shrink-0 text-[12.5px] tabular-nums text-muted-foreground">
                {longDateTime(e.at)}
              </time>
              <Link href={`/staff/clients/${e.client.id}`} className="w-[150px] shrink-0 font-medium text-ink hover:text-crimson">
                {e.client.name}
              </Link>
              <span className="min-w-0 flex-1 text-ink">
                {e.href ? (
                  <Link href={e.href} className="hover:text-crimson hover:underline">
                    {e.text}
                  </Link>
                ) : (
                  e.text
                )}
                {e.sample && <SampleTag />}
              </span>
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{AUDIT_TYPES.find((t) => t.id === e.type)?.label}</span>
            </li>
          ))}
        </ol>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-[13px]">
          {page > 1 ? <Link href={q({ page: String(page - 1) })} className="border-b border-crimson text-ink">← Newer</Link> : <span />}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? <Link href={q({ page: String(page + 1) })} className="border-b border-crimson text-ink">Older →</Link> : <span />}
        </nav>
      )}
    </StaffShell>
  );
}
