import "server-only";
import { type ActivityEvent, type Enquiry, getActivity, getEnquiries, savedFrom } from "./activity";
import { readSavedMandate } from "./mandate";
import { getMandateHistory, type MandateChange } from "./mandate-history";
import { getMeetings, meetingGroup, type Meeting } from "./meetings";
import { getNdasFor } from "./nda";
import { getAllProperties } from "./properties";
import { getStaffReview, ndaKey, type StaffReview } from "./staff-review";
import type { Property, User } from "./types";
import { listClientsOf } from "./users";

// Everything the staff pages show about clients, gathered in one place.

export type ClientNda = { propertyId: string; signedAt: string; confirmedAt?: string };

export type ClientFile = {
  client: User;
  events: ActivityEvent[];
  enquiries: (Enquiry & { handledAt?: string })[];
  ndas: ClientNda[];
  saved: string[];
  lastActive?: string;
  viewsThisWeek: number;
  meetings: Meeting[];
  mandateHistory: MandateChange[];
};

/** The clients a staff member looks after. Advisors: their own; admins: everyone (all are with a1 in the demo). */
export function clientsFor(staff: User): User[] {
  return listClientsOf(staff.role === "admin" ? "a1" : staff.id);
}

export async function clientFile(client: User, review: StaffReview): Promise<ClientFile> {
  const [events, enquiries, ndaRecord, savedMandate, meetings, mandateHistory] = await Promise.all([
    getActivity(client.id),
    getEnquiries(client.id),
    getNdasFor(client.id),
    readSavedMandate(client.id),
    getMeetings(client.id),
    getMandateHistory(client.id),
  ]);
  // The advisor sees the investor's current mandate (their latest edit), not the default.
  client = savedMandate ? { ...client, mandate: savedMandate } : client;
  const weekAgo = Date.now() - 7 * 86_400_000;
  return {
    client,
    events,
    enquiries: enquiries.map((e) => ({ ...e, handledAt: review.handled[e.ref] })),
    ndas: Object.entries(ndaRecord)
      .map(([propertyId, signedAt]) => ({
        propertyId,
        signedAt,
        confirmedAt: review.ndaConfirmed[ndaKey(client.id, propertyId)],
      }))
      .sort((a, b) => b.signedAt.localeCompare(a.signedAt)),
    saved: savedFrom(events),
    lastActive: events[0]?.at,
    // Real events only: the built-in "Sample" history is never counted.
    viewsThisWeek: events.filter((e) => !e.sample && e.type === "view" && Date.parse(e.at) >= weekAgo).length,
    meetings,
    mandateHistory,
  };
}

export async function clientFiles(staff: User) {
  const review = await getStaffReview();
  const files = await Promise.all(clientsFor(staff).map((c) => clientFile(c, review)));
  // Most recently active first.
  return files.sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? ""));
}

/** id → property (archived included), so feeds can name every deal. */
export async function propertyIndex(): Promise<Map<string, Property>> {
  return new Map((await getAllProperties()).map((p) => [p.id, p]));
}

export type FeedItem = ActivityEvent & { client: User; count: number };

/**
 * One feed for several clients, newest first. Repeat views of the same deal by
 * the same client on the same day are folded into one line ("viewed 3 times").
 */
export function buildFeed(files: ClientFile[], limit = 20): FeedItem[] {
  const items: FeedItem[] = [];
  for (const f of files) {
    for (const e of f.events) {
      const prev = items.find(
        (i) =>
          i.client.id === f.client.id &&
          i.type === "view" &&
          e.type === "view" &&
          i.propertyId === e.propertyId &&
          i.at.slice(0, 10) === e.at.slice(0, 10),
      );
      if (prev) prev.count++;
      else items.push({ ...e, client: f.client, count: 1 });
    }
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ─── Analytics ───────────────────────────────────────────────────────────────
// Worked out only from records actually stored (never the "Sample" examples).
// Range metrics count events inside the window; status metrics are as of now.

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
export const parseRange = (v: unknown): RangeDays => (RANGES.includes(Number(v) as RangeDays) ? (Number(v) as RangeDays) : 7);

export type Metric = "views" | "saved" | "ndas" | "enquiries";
export const METRICS: { id: Metric; label: string; kind: "range" | "status"; note: string }[] = [
  { id: "views", label: "Views", kind: "range", note: "Property views" },
  { id: "saved", label: "Saved", kind: "status", note: "Current favourites (from recorded saves and removals)" },
  { id: "ndas", label: "NDAs", kind: "range", note: "NDAs signed" },
  { id: "enquiries", label: "Enquiries", kind: "status", note: "Open enquiries (current)" },
];

export function metricFor(f: ClientFile, metric: Metric, days: number) {
  const since = Date.now() - days * 86_400_000;
  const real = f.events.filter((e) => !e.sample);
  switch (metric) {
    case "views":
      return real.filter((e) => e.type === "view" && Date.parse(e.at) >= since).length;
    case "saved":
      return savedFrom(real).length;
    case "ndas":
      return f.ndas.filter((n) => Date.parse(n.signedAt) >= since).length;
    case "enquiries":
      return f.enquiries.filter((e) => !e.sample && !e.handledAt).length;
  }
}

/** The earliest real record we hold, so screens can say where history starts. */
export function earliestRecord(files: ClientFile[]) {
  const dates = files.flatMap((f) => [
    ...f.events.filter((e) => !e.sample).map((e) => e.at),
    ...f.enquiries.filter((e) => !e.sample).map((e) => e.at),
    ...f.ndas.map((n) => n.signedAt),
    ...f.meetings.map((m) => m.createdAt),
    ...f.mandateHistory.map((h) => h.at),
  ]);
  return dates.sort()[0] ?? null;
}

export type AttentionItem = {
  kind: "meeting-request" | "enquiry" | "upcoming" | "mandate";
  at: string;
  client: User;
  title: string;
  detail: string;
  href: string;
  priority: number;
};

/** Things to act on, most urgent first: meeting requests, unanswered enquiries, meetings soon, recent mandate changes. */
export function needsAttention(files: ClientFile[], properties: Map<string, Property>): AttentionItem[] {
  const items: AttentionItem[] = [];
  const name = (id?: string) => (id ? (properties.get(id)?.name ?? "a listing") : "");
  const week = Date.now() + 7 * 86_400_000;
  const recent = Date.now() - 7 * 86_400_000;
  for (const f of files) {
    for (const m of f.meetings) {
      const g = meetingGroup(m);
      if (g === "pending") {
        items.push({ kind: "meeting-request", at: m.log.at(-1)!.at, client: f.client, title: "Requested a meeting", detail: name(m.propertyId) || `${m.durationMin}-minute call`, href: "/staff/meetings", priority: 0 });
      } else if (g === "upcoming" && Date.parse(m.start) < week) {
        items.push({ kind: "upcoming", at: m.start, client: f.client, title: "Meeting coming up", detail: name(m.propertyId) || `${m.durationMin}-minute call`, href: "/staff/meetings", priority: 2 });
      }
    }
    for (const e of f.enquiries) {
      if (e.handledAt || e.sample) continue;
      // A callback already answered with a proposed time is not unanswered.
      if (f.meetings.some((m) => m.enquiryRef === e.ref)) continue;
      items.push({ kind: "enquiry", at: e.at, client: f.client, title: e.via ? "Asked for a call" : "Sent an enquiry", detail: name(e.propertyId) || "General enquiry", href: `/staff/enquiries?status=open#${e.ref}`, priority: 1 });
    }
    const h = f.mandateHistory[0];
    if (h && Date.parse(h.at) >= recent) {
      items.push({ kind: "mandate", at: h.at, client: f.client, title: "Updated their mandate", detail: h.changes.map((c) => c.field === "minYield" ? `yield ${c.after}` : c.after).join(" · ").slice(0, 80), href: `/staff/clients/${f.client.id}?tab=mandate`, priority: 3 });
    }
  }
  return items.sort((a, b) => a.priority - b.priority || b.at.localeCompare(a.at));
}

// ─── Audit log ───────────────────────────────────────────────────────────────
// Every recorded event for the advisor's investors, newest first. Built from
// the stored records; "Sample" examples keep their label. Separate from any
// security audit (sign-ins are not part of this).

export type AuditType = "view" | "save" | "unsave" | "im" | "nda" | "enquiry" | "mandate" | "meeting";
export const AUDIT_TYPES: { id: AuditType; label: string }[] = [
  { id: "view", label: "Views" },
  { id: "save", label: "Saved" },
  { id: "unsave", label: "Removed" },
  { id: "im", label: "IM downloads" },
  { id: "nda", label: "NDAs" },
  { id: "enquiry", label: "Enquiries" },
  { id: "mandate", label: "Mandate changes" },
  { id: "meeting", label: "Meetings" },
];

export type AuditEntry = { key: string; at: string; client: User; type: AuditType; text: string; propertyId?: string; href?: string; sample?: boolean };

export function auditEntries(files: ClientFile[], properties: Map<string, Property>): AuditEntry[] {
  const out: AuditEntry[] = [];
  const name = (id?: string) => (id ? (properties.get(id)?.name ?? "a removed listing") : "");
  const VERB: Record<string, string> = { view: "Viewed", save: "Added to favourites", unsave: "Removed from favourites", im: "Downloaded the IM for", nda: "Signed the NDA for" };
  for (const f of files) {
    const c = f.client;
    f.events.forEach((e, i) => {
      if (e.type === "enquiry") return; // shown from the enquiry record itself
      out.push({ key: `${c.id}-e-${e.at}-${i}`, at: e.at, client: c, type: e.type as AuditType, text: `${VERB[e.type]} ${name(e.propertyId)}`, propertyId: e.propertyId, href: `/property/${e.propertyId}`, sample: e.sample });
    });
    for (const e of f.enquiries) {
      out.push({ key: `${c.id}-q-${e.ref}`, at: e.at, client: c, type: "enquiry", text: `${e.via ? "Asked for a call" : "Sent an enquiry"}${e.propertyId ? ` about ${name(e.propertyId)}` : ""} (${e.ref})`, href: `/staff/enquiries#${e.ref}`, sample: e.sample });
      if (e.handledAt) out.push({ key: `${c.id}-h-${e.ref}`, at: e.handledAt, client: c, type: "enquiry", text: `Enquiry ${e.ref} marked as handled by Knight Frank` });
    }
    for (const h of f.mandateHistory) {
      out.push({ key: `${c.id}-m-${h.version}`, at: h.at, client: c, type: "mandate", text: `Mandate version ${h.version}: ${h.changes.map((x) => `${x.field === "minYield" ? "yield" : x.field} ${x.before} → ${x.after}`).join("; ")}`, href: `/staff/clients/${c.id}?tab=mandate` });
    }
    for (const m of f.meetings) {
      m.log.forEach((l, i) => {
        const actor = l.actorId === c.id ? c.name.split(" ")[0] : "Knight Frank";
        out.push({ key: `${c.id}-${m.id}-${i}`, at: l.at, client: c, type: "meeting", text: `${actor} ${l.action} ${l.action === "requested" || l.action === "proposed" ? "a time for" : ""} meeting ${m.id}${m.propertyId ? ` (${name(m.propertyId)})` : ""}`.replace(/\s+/g, " "), href: "/staff/meetings" });
      });
    }
  }
  // Newest first; ties keep a stable order by key.
  return out.sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key));
}

/** Start of a "7" / "30" / "90" day window as a timestamp; 0 for "all". */
export function windowStart(range: string) {
  return range === "all" ? 0 : Date.now() - Number(range) * 86_400_000;
}
