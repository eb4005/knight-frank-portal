import "server-only";
import { canSeeDetails, getNdas } from "./nda";
import { readSigned, writeSigned } from "./signed-cookie";
import { getStaffReview } from "./staff-review";
import { clientFile, clientFiles, propertyIndex, type ClientFile } from "./staff-data";
import type { User } from "./types";

// In-app notifications. Nothing is stored here: each one is derived from a
// real record the portal already keeps (meeting logs, enquiries, NDAs, mandate
// versions), so a notification can never describe something that didn't
// happen. Only "when did this person last read them" is saved, in a signed
// cookie per user. Built-in "Sample" history never notifies.

export type Notification = { key: string; at: string; text: string; href: string };

const KEEP = 12;
const seenCookie = (userId: string) => `kf_seen_${userId}`;

const MEETING_VERB: Record<string, string> = {
  requested: "requested a meeting",
  accepted: "accepted the meeting time",
  declined: "declined the meeting",
  proposed: "proposed a new meeting time",
  cancelled: "cancelled the meeting",
};

export async function getLastRead(userId: string): Promise<string> {
  return (await readSigned<{ at: string }>(seenCookie(userId), userId))?.at ?? "";
}

export async function markAllRead(userId: string) {
  await writeSigned(seenCookie(userId), userId, { at: new Date().toISOString() }, { days: 365, maxChars: 200, shrink: () => null });
}

function forStaff(files: ClientFile[], name: (id?: string) => string): Notification[] {
  const out: Notification[] = [];
  for (const f of files) {
    const c = f.client;
    const first = c.name.split(" ")[0];
    for (const m of f.meetings)
      m.log.forEach((l, i) => {
        if (l.actorId !== c.id) return; // only what the investor did
        out.push({ key: `${m.id}-${i}`, at: l.at, text: `${c.name} ${MEETING_VERB[l.action]}${m.propertyId ? ` · ${name(m.propertyId)}` : ""}`, href: "/staff/meetings" });
      });
    for (const e of f.enquiries) {
      if (e.sample) continue;
      out.push({ key: `q-${e.ref}`, at: e.at, text: `${c.name} ${e.via ? "asked for a call" : "sent an enquiry"}${e.propertyId ? ` · ${name(e.propertyId)}` : ""}`, href: `/staff/enquiries#${e.ref}` });
    }
    for (const e of f.events) {
      if (e.sample || e.type !== "nda") continue;
      out.push({ key: `n-${c.id}-${e.propertyId}-${e.at}`, at: e.at, text: `${c.name} signed the NDA · ${name(e.propertyId)}`, href: "/staff/enquiries#ndas" });
    }
    for (const h of f.mandateHistory) {
      if (h.actorId !== c.id) continue;
      out.push({ key: `m-${c.id}-${h.version}`, at: h.at, text: `${first} updated their mandate (version ${h.version})`, href: `/staff/clients/${c.id}?tab=mandate` });
    }
  }
  return out;
}

function forInvestor(f: ClientFile, advisorName: string, name: (id?: string) => string): Notification[] {
  const out: Notification[] = [];
  for (const m of f.meetings)
    m.log.forEach((l, i) => {
      if (l.actorId === f.client.id) return; // only what Knight Frank did
      out.push({ key: `${m.id}-${i}`, at: l.at, text: `${advisorName} ${MEETING_VERB[l.action]}${m.propertyId && name(m.propertyId) ? ` · ${name(m.propertyId)}` : ""}`, href: "/meetings" });
    });
  for (const e of f.enquiries) {
    if (e.sample || !e.handledAt) continue;
    const deal = name(e.propertyId);
    out.push({ key: `h-${e.ref}`, at: e.handledAt, text: `Knight Frank followed up your enquiry${deal ? ` about ${deal}` : ""} (${e.ref})`, href: deal ? `/property/${e.propertyId}` : "/" });
  }
  return out;
}

/** The newest notifications for this person, and how many arrived since they last read them. */
export async function getNotifications(user: User, advisorName = "Your advisor") {
  const [properties, lastRead] = await Promise.all([propertyIndex(), getLastRead(user.id)]);
  let list: Notification[];
  if (user.role === "investor") {
    const [f, ndas] = await Promise.all([getStaffReview().then((r) => clientFile(user, r)), getNdas(user)]);
    // Name a deal only if this investor may see it in full (an off-market deal stays unnamed before the NDA).
    list = forInvestor(f, advisorName, (id) => {
      const p = id ? properties.get(id) : undefined;
      return p && canSeeDetails(user, p, ndas) ? p.name : "";
    });
  } else {
    list = forStaff(await clientFiles(user), (id) => (id ? (properties.get(id)?.name ?? "a removed listing") : ""));
  }
  const items = list.sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key)).slice(0, KEEP);
  return { items: items.map((n) => ({ ...n, unread: n.at > lastRead })), unread: list.filter((n) => n.at > lastRead).length };
}
