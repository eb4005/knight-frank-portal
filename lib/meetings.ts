import "server-only";
import { randomBytes } from "node:crypto";
import { readSigned, writeSigned } from "./signed-cookie";
import type { User } from "./types";

// Meeting requests between an investor and their assigned advisor: one shared
// record that the investor, the advisor and the assistant all read.
//
//   investor requests a slot        → pending            (awaiting the advisor)
//   advisor accepts                 → confirmed
//   advisor declines                → declined
//   advisor proposes another time   → awaiting-investor
//   investor accepts the proposal   → confirmed
//   investor declines the proposal  → declined
//   either side cancels a confirmed → cancelled
//
// Every change bumps `version` and appends to `log` (who, what, when, any
// shared message). An action must quote the version it was based on, so a
// stale screen or a double click can't act twice. Times are UTC instants plus
// the IANA zone they were requested in. Nothing here sends email or calendar
// invites: decisions show in the app only.
//
// Prototype storage: a signed, httpOnly cookie per investor, on this browser
// (the demo signs in as the investor, then as the advisor). Production: one
// meetings table and an append-only log table, written in a transaction.

export type MeetingStatus = "pending" | "awaiting-investor" | "confirmed" | "declined" | "cancelled";
export type MeetingAction = "requested" | "accepted" | "declined" | "proposed" | "cancelled";

export type MeetingLogEntry = {
  at: string; // ISO, UTC
  actorId: string;
  action: MeetingAction;
  start?: string; // the slot this action is about
  message?: string; // shared with the other side
};

export type Meeting = {
  id: string;
  investorId: string;
  advisorId: string;
  propertyId?: string;
  /** The enquiry this answers (an advisor proposing a time for a callback request). */
  enquiryRef?: string;
  topic: "call" | "viewing";
  durationMin: number;
  /** The zone the investor asked in (times are shown in it, and in London). */
  tz: string;
  /** The slot the investor asked for (absent when the advisor started it from a callback). */
  requestedStart?: string;
  /** The slot currently on the table: requested, proposed or agreed. */
  start: string;
  status: MeetingStatus;
  version: number;
  createdAt: string;
  log: MeetingLogEntry[];
};

export const DURATIONS = [30, 45, 60] as const;
const KEEP = 8;
const cookieName = (investorId: string) => `kf_meet_${investorId}`;

export async function getMeetings(investorId: string): Promise<Meeting[]> {
  return (await readSigned<Meeting[]>(cookieName(investorId), investorId)) ?? [];
}

async function saveMeetings(investorId: string, list: Meeting[]) {
  // Keep open ones first; finished ones are dropped oldest-first when space runs out.
  const open = list.filter((m) => isOpen(m));
  const done = list.filter((m) => !isOpen(m)).sort((a, b) => b.start.localeCompare(a.start));
  const ok = await writeSigned(cookieName(investorId), investorId, [...open, ...done].slice(0, KEEP), {
    days: 90,
    maxChars: 3200,
    shrink: (l) => {
      const i = l.findLastIndex((m) => !isOpen(m));
      return i >= 0 ? l.filter((_, j) => j !== i) : null;
    },
  });
  if (!ok) throw new MeetingError("There's no room to save this request in the prototype's storage.");
}

export class MeetingError extends Error {}

const now = () => Date.now();
const endOf = (m: Pick<Meeting, "start" | "durationMin">) => Date.parse(m.start) + m.durationMin * 60_000;
export const isOpen = (m: Meeting) =>
  (m.status === "pending" || m.status === "awaiting-investor" || m.status === "confirmed") && endOf(m) > now();

/** Where a meeting sits for the lists: Pending, Awaiting investor, Upcoming or Past. */
export function meetingGroup(m: Meeting): "pending" | "awaiting-investor" | "upcoming" | "past" {
  if (!isOpen(m)) return "past";
  if (m.status === "confirmed") return "upcoming";
  return m.status === "pending" ? "pending" : "awaiting-investor";
}

/** "Expired" when a request was never answered before its time passed. */
export function outcomeLabel(m: Meeting) {
  if (m.status === "confirmed") return endOf(m) > now() ? "Confirmed" : "Held (confirmed)";
  if (m.status === "pending" || m.status === "awaiting-investor") return endOf(m) > now() ? (m.status === "pending" ? "Awaiting advisor" : "Awaiting investor") : "Expired, not answered";
  return m.status === "declined" ? "Declined" : "Cancelled";
}

/** A confirmed meeting of this advisor (with any client) overlapping the slot. */
async function clash(advisorClients: User[], start: string, durationMin: number, ignoreId?: string) {
  const s = Date.parse(start);
  const e = s + durationMin * 60_000;
  for (const c of advisorClients) {
    for (const m of await getMeetings(c.id)) {
      if (m.id === ignoreId || m.status !== "confirmed") continue;
      if (Date.parse(m.start) < e && endOf(m) > s) return m;
    }
  }
  return null;
}

function checkFuture(start: string) {
  if (Date.parse(start) < now() + 15 * 60_000) throw new MeetingError("Choose a time at least 15 minutes from now.");
}

function find(list: Meeting[], id: string, version: number) {
  const m = list.find((x) => x.id === id);
  if (!m) throw new MeetingError("That meeting request no longer exists.");
  if (m.version !== version) throw new MeetingError("This request has changed since you opened it. The latest version is shown now.");
  return m;
}

function apply(m: Meeting, actorId: string, action: MeetingAction, patch: Partial<Meeting>, message?: string) {
  Object.assign(m, patch);
  m.version += 1;
  m.log.push({ at: new Date().toISOString(), actorId, action, start: m.start, ...(message ? { message } : {}) });
}

// ─── Investor ─────────────────────────────────────────────────────────────────

export async function requestMeeting(
  investor: User,
  advisorClients: User[],
  input: { start: string; tz: string; durationMin: number; topic: Meeting["topic"]; propertyId?: string; message?: string },
) {
  if (!investor.advisorId) throw new MeetingError("You don't have an assigned advisor yet.");
  checkFuture(input.start);
  const list = await getMeetings(investor.id);
  // A repeated submit of the same slot is the same request, not a second one.
  const same = list.find((m) => isOpen(m) && m.start === input.start && m.propertyId === input.propertyId);
  if (same) return same;
  if (await clash(advisorClients, input.start, input.durationMin)) {
    throw new MeetingError("Your advisor already has a meeting at that time. Please choose another slot.");
  }
  const m: Meeting = {
    id: `MTG-${randomBytes(3).toString("hex").toUpperCase()}`,
    investorId: investor.id,
    advisorId: investor.advisorId,
    ...(input.propertyId ? { propertyId: input.propertyId } : {}),
    topic: input.topic,
    durationMin: input.durationMin,
    tz: input.tz,
    requestedStart: input.start,
    start: input.start,
    status: "pending",
    version: 1,
    createdAt: new Date().toISOString(),
    log: [{ at: new Date().toISOString(), actorId: investor.id, action: "requested", start: input.start, ...(input.message ? { message: input.message } : {}) }],
  };
  await saveMeetings(investor.id, [m, ...list]);
  return m;
}

export async function investorRespond(investor: User, advisorClients: User[], id: string, version: number, accept: boolean) {
  const list = await getMeetings(investor.id);
  const m = find(list, id, version);
  if (m.status !== "awaiting-investor") throw new MeetingError("There is no proposal to answer on this request.");
  if (accept) {
    checkFuture(m.start);
    if (await clash(advisorClients, m.start, m.durationMin, m.id)) throw new MeetingError("That time is no longer free. Please ask for another.");
    apply(m, investor.id, "accepted", { status: "confirmed" });
  } else apply(m, investor.id, "declined", { status: "declined" });
  await saveMeetings(investor.id, list);
  return m;
}

// ─── Advisor ──────────────────────────────────────────────────────────────────

export async function advisorRespond(
  advisor: User,
  advisorClients: User[],
  investorId: string,
  id: string,
  version: number,
  action: "accept" | "decline" | "propose",
  input: { start?: string; message?: string } = {},
) {
  const list = await getMeetings(investorId);
  const m = find(list, id, version);
  if (m.advisorId !== advisor.id) throw new MeetingError("Only the investor's assigned advisor can answer this request.");
  if (m.status !== "pending") throw new MeetingError("This request isn't waiting for you.");
  if (action === "accept") {
    checkFuture(m.start);
    if (await clash(advisorClients, m.start, m.durationMin, m.id)) throw new MeetingError("You already have a meeting at that time. Propose another time instead.");
    apply(m, advisor.id, "accepted", { status: "confirmed" }, input.message);
  } else if (action === "decline") {
    apply(m, advisor.id, "declined", { status: "declined" }, input.message);
  } else {
    const start = input.start;
    if (!start) throw new MeetingError("Choose the time you'd like to propose.");
    checkFuture(start);
    if (start === m.start) throw new MeetingError("Choose a different time from the one requested.");
    if (await clash(advisorClients, start, m.durationMin, m.id)) throw new MeetingError("You already have a meeting at that time.");
    apply(m, advisor.id, "proposed", { status: "awaiting-investor", start }, input.message);
  }
  await saveMeetings(investorId, list);
  return m;
}

/** The advisor answers a callback request that had no time by proposing one. */
export async function proposeForCallback(
  advisor: User,
  advisorClients: User[],
  investor: User,
  enquiry: { ref: string; propertyId: string; topics: string[] },
  input: { start: string; tz: string; durationMin: number; message?: string },
) {
  if (investor.advisorId !== advisor.id) throw new MeetingError("Only the investor's assigned advisor can propose a time.");
  checkFuture(input.start);
  const list = await getMeetings(investor.id);
  const existing = list.find((m) => m.enquiryRef === enquiry.ref && isOpen(m));
  if (existing) throw new MeetingError("A time has already been proposed for this request.");
  if (await clash(advisorClients, input.start, input.durationMin)) throw new MeetingError("You already have a meeting at that time.");
  const at = new Date().toISOString();
  const m: Meeting = {
    id: `MTG-${randomBytes(3).toString("hex").toUpperCase()}`,
    investorId: investor.id,
    advisorId: advisor.id,
    ...(enquiry.propertyId ? { propertyId: enquiry.propertyId } : {}),
    enquiryRef: enquiry.ref,
    topic: enquiry.topics.includes("viewing") ? "viewing" : "call",
    durationMin: input.durationMin,
    tz: input.tz,
    start: input.start,
    status: "awaiting-investor",
    version: 1,
    createdAt: at,
    log: [{ at, actorId: advisor.id, action: "proposed", start: input.start, ...(input.message ? { message: input.message } : {}) }],
  };
  await saveMeetings(investor.id, [m, ...list]);
  return m;
}

// ─── Either side ──────────────────────────────────────────────────────────────

export async function cancelMeeting(actor: User, investorId: string, id: string, version: number, message?: string) {
  const list = await getMeetings(investorId);
  const m = find(list, id, version);
  const party = actor.id === m.investorId || actor.id === m.advisorId;
  if (!party) throw new MeetingError("Only the people in this meeting can cancel it.");
  if (m.status !== "confirmed" || endOf(m) <= now()) throw new MeetingError("Only an upcoming confirmed meeting can be cancelled.");
  apply(m, actor.id, "cancelled", { status: "cancelled" }, message);
  await saveMeetings(investorId, list);
  return m;
}
