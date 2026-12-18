import "server-only";
import { type AttentionItem, auditEntries, type ClientFile, earliestRecord, type Metric, metricFor, METRICS, needsAttention, RANGES, type RangeDays } from "../staff-data";
import { meetingGroup } from "../meetings";
import { longDateTime, shortDate, timeAgo } from "../format";
import { assetClassLabel, regionLabel } from "../taxonomy";
import { bothZones } from "../time";
import type { Mandate, Property } from "../types";
import { findUserById } from "../users";

// What the admin overview shows, worked out on the server from the records the
// portal holds (never the "Sample" examples) and sent to the page as plain text
// and numbers. A period before the first record is null ("no records"), not 0.

const DAY = 86_400_000;

export type Bar = { label: string; title: string; value: number | null };
export type Activity = {
  /** metric → days → one bar per day (per week for 90 days). */
  overTime: Record<Metric, Record<RangeDays, Bar[]>>;
  /** metric → days → one value per investor, in the order of `people`. */
  byInvestor: Record<Metric, Record<RangeDays, number[]>>;
  /** `recorded`: whether this browser holds anything real for them. */
  people: { id: string; name: string; recorded: boolean }[];
  since: string | null;
};

/** When things happened, per metric. "Saved" counts additions to favourites. */
function timestamps(files: ClientFile[], metric: Metric): number[] {
  const at = (iso: string) => Date.parse(iso);
  return files.flatMap((f) => {
    if (metric === "ndas") return f.ndas.map((n) => at(n.signedAt));
    if (metric === "enquiries") return f.enquiries.filter((e) => !e.sample).map((e) => at(e.at));
    const type = metric === "views" ? "view" : "save";
    return f.events.filter((e) => !e.sample && e.type === type).map((e) => at(e.at));
  });
}

const dayKey = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" }); // 2026-12-18
const short = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

export function barsOverTime(times: number[], days: RangeDays, since: string | null, now = Date.now()): Bar[] {
  const step = days === 90 ? 7 : 1;
  const count = Math.ceil(days / step);
  const first = since ? dayKey(Date.parse(since)) : null;
  const perDay = new Map<string, number>();
  for (const t of times) perDay.set(dayKey(t), (perDay.get(dayKey(t)) ?? 0) + 1);
  return Array.from({ length: count }, (_, i) => {
    const end = now - (count - 1 - i) * step * DAY;
    const dates = Array.from({ length: step }, (_, k) => end - (step - 1 - k) * DAY);
    const known = first != null && dayKey(end) >= first;
    const title = step === 1 ? short(end) : `${short(dates[0])} – ${short(end)}`;
    return { label: short(step === 1 ? end : dates[0]), title, value: known ? dates.reduce((s, d) => s + (perDay.get(dayKey(d)) ?? 0), 0) : null };
  });
}

export function adminActivity(files: ClientFile[]): Activity {
  const since = earliestRecord(files);
  const ordered = [...files].sort((a, b) => a.client.id.localeCompare(b.client.id)); // a person keeps their place
  const table = <T,>(cell: (m: Metric, d: RangeDays) => T) =>
    Object.fromEntries(METRICS.map(({ id }) => [id, Object.fromEntries(RANGES.map((d) => [d, cell(id, d)]))])) as Record<Metric, Record<RangeDays, T>>;
  return {
    overTime: table((m, d) => barsOverTime(timestamps(files, m), d, since)),
    byInvestor: table((m, d) => ordered.map((f) => metricFor(f, m, d))),
    people: ordered.map((f) => ({ id: f.client.id, name: f.client.name, recorded: earliestRecord([f]) != null })),
    since: since && shortDate(since),
  };
}

/** The advisor's "Needs attention" rules, plus NDAs waiting for confirmation. */
export function adminAttention(files: ClientFile[], properties: Map<string, Property>) {
  const ndas = files.flatMap((f) =>
    f.ndas
      .filter((n) => !n.confirmedAt)
      .map((n) => ({ at: n.signedAt, client: f.client, title: "NDA to confirm", detail: properties.get(n.propertyId)?.name ?? "a removed listing", href: "/staff/enquiries#ndas", priority: 1, kind: "nda" as const })),
  );
  return [...needsAttention(files, properties), ...ndas]
    .sort((a, b) => a.priority - b.priority || b.at.localeCompare(a.at))
    .map((it: Omit<AttentionItem, "kind"> & { kind: AttentionItem["kind"] | "nda" }) => ({
      name: it.client.name,
      title: it.title,
      detail: it.detail,
      href: it.href,
      when: it.kind === "upcoming" ? longDateTime(it.at) : timeAgo(it.at),
    }));
}
export type Attention = ReturnType<typeof adminAttention>[number];

export type InvestorSummary = {
  id: string;
  name: string;
  title: string;
  organisation: string;
  email: string;
  advisor: string | null;
  mandate?: Mandate;
  mandateLine: string;
  lastActive: string | null;
  views: number;
  saved: number;
  ndas: number;
  openEnquiries: number;
  nextMeeting: string | null;
  recent: { key: string; at: string; text: string; href?: string }[];
};

export function investorSummaries(files: ClientFile[], properties: Map<string, Property>): InvestorSummary[] {
  return files.map((f) => {
    const c = f.client;
    const m = c.mandate;
    const real = auditEntries([f], properties).filter((e) => !e.sample);
    const next = f.meetings.filter((x) => meetingGroup(x) === "upcoming").sort((a, b) => a.start.localeCompare(b.start))[0];
    return {
      id: c.id,
      name: c.name,
      title: c.title,
      organisation: c.organisation,
      email: c.email,
      advisor: (c.advisorId && findUserById(c.advisorId)?.name) || null,
      mandate: m,
      mandateLine: m ? `${m.regions.map(regionLabel).join(", ")} · ${m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ")}` : "No mandate recorded",
      lastActive: real[0] ? timeAgo(real[0].at) : null,
      views: metricFor(f, "views", 7),
      saved: metricFor(f, "saved", 7),
      ndas: f.ndas.length,
      openEnquiries: metricFor(f, "enquiries", 7),
      nextMeeting: next ? bothZones(next.start, next.tz) : null,
      recent: real.slice(0, 5).map((e) => ({ key: e.key, at: longDateTime(e.at), text: e.text, href: e.href })),
    };
  });
}
