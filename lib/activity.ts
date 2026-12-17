import "server-only";
import { readSigned, writeSigned } from "./signed-cookie";

// What each investor does on the platform, for their Knight Frank advisor:
// properties viewed and saved, NDAs signed, IMs downloaded, enquiries sent.
//
// Prototype: kept in a signed cookie per investor (lib/signed-cookie.ts), so
// the advisor sees it when they sign in on the same browser. A few "sample"
// events are added so the staff view isn't empty on a fresh browser; they are
// labelled "Sample" on screen. Production: an events table written by the
// same calls, with consent covered in the client agreement.

export type ActivityType = "view" | "save" | "unsave" | "nda" | "im" | "enquiry";

export type ActivityEvent = {
  type: ActivityType;
  propertyId: string;
  at: string; // ISO date
  sample?: boolean;
};

export type Enquiry = {
  ref: string;
  /** "" = a general request (e.g. a call requested through the assistant, not about one deal). */
  propertyId: string;
  at: string;
  topics: string[];
  message: string;
  /** Preferred time, as the investor wrote it ("today at 14:50"). */
  when?: string;
  /** Sent from the AI assistant (after the investor confirmed), not the property page form. */
  via?: "assistant";
  sample?: boolean;
};

export const TOPIC_LABEL: Record<string, string> = {
  pricing: "Pricing and terms",
  viewing: "Arrange a viewing",
  call: "Call with the deal team",
  documents: "Data room access",
};

const DAYS = 90;
const MAX_EVENTS = 60;
const MAX_ENQUIRIES = 6;
/** Enquiry messages are cut to this length in the cookie (production: stored in full). */
const MESSAGE_CHARS = 280;

// Short keys keep the cookie small.
type StoredEvent = { t: ActivityType; p: string; a: string };
type StoredEnquiry = { r: string; p: string; a: string; t: string[]; m: string; w?: string; v?: "assistant" };

const activityCookie = (userId: string) => `kf_act_${userId}`;
const enquiryCookie = (userId: string) => `kf_enq_${userId}`;

// ─── Sample history (labelled "Sample" in the staff view) ────────────────────

const daysAgo = (d: number, hour = 10) => {
  const t = new Date(Date.now() - d * 86_400_000);
  t.setUTCHours(hour, 0, 0, 0);
  return t.toISOString();
};

function sampleEvents(userId: string): ActivityEvent[] {
  const e = (type: ActivityType, propertyId: string, at: string): ActivityEvent => ({
    type,
    propertyId,
    at,
    sample: true,
  });
  switch (userId) {
    case "u1":
      return [
        e("view", "rhine-gateway-logistics-park", daysAgo(6, 9)),
        e("view", "rhine-gateway-logistics-park", daysAgo(5, 14)),
        e("im", "rhine-gateway-logistics-park", daysAgo(5, 14)),
        e("view", "coslada-urban-logistics", daysAgo(4, 11)),
      ];
    case "u2":
      return [
        e("view", "10-throgmorton-avenue", daysAgo(3, 8)),
        e("view", "77-bastwick-street", daysAgo(3, 8)),
        e("view", "10-throgmorton-avenue", daysAgo(2, 16)),
        e("save", "10-throgmorton-avenue", daysAgo(2, 16)),
        e("view", "10-throgmorton-avenue", daysAgo(1, 9)),
        e("im", "10-throgmorton-avenue", daysAgo(1, 9)),
        e("enquiry", "10-throgmorton-avenue", daysAgo(1, 10)),
      ];
    case "u3":
      return [
        e("view", "seminyak-beach-resort", daysAgo(9, 3)),
        e("view", "broadbeach-ocean-hotel", daysAgo(8, 2)),
        e("save", "broadbeach-ocean-hotel", daysAgo(8, 2)),
        e("view", "kowloon-harbour-hotel", daysAgo(7, 4)),
      ];
    default:
      return [];
  }
}

function sampleEnquiries(userId: string): Enquiry[] {
  if (userId !== "u2") return [];
  return [
    {
      ref: "ENQ-5A3C1E",
      propertyId: "10-throgmorton-avenue",
      at: daysAgo(1, 10),
      topics: ["pricing", "call"],
      message: "Could we discuss the vendor's pricing expectations and the lease events before our investment committee?",
      sample: true,
    },
  ];
}

// ─── Reading ─────────────────────────────────────────────────────────────────

/** Everything an investor has done, newest first (sample history included). */
export async function getActivity(userId: string): Promise<ActivityEvent[]> {
  const stored = (await readSigned<StoredEvent[]>(activityCookie(userId), userId)) ?? [];
  const real = stored.map((s) => ({ type: s.t, propertyId: s.p, at: s.a }));
  return [...real, ...sampleEvents(userId)].sort((a, b) => b.at.localeCompare(a.at));
}

/** An investor's enquiries, newest first (sample ones included). */
export async function getEnquiries(userId: string): Promise<Enquiry[]> {
  const stored = (await readSigned<StoredEnquiry[]>(enquiryCookie(userId), userId)) ?? [];
  const real = stored.map((s) => ({
    ref: s.r,
    propertyId: s.p,
    at: s.a,
    topics: s.t,
    message: s.m,
    ...(s.w ? { when: s.w } : {}),
    ...(s.v ? { via: s.v } : {}),
  }));
  return [...real, ...sampleEnquiries(userId)].sort((a, b) => b.at.localeCompare(a.at));
}

/** Deals currently saved, worked out from save / unsave events. */
export function savedFrom(events: ActivityEvent[]): string[] {
  const state = new Map<string, boolean>();
  // Oldest first, so the latest event wins.
  for (const e of [...events].reverse()) {
    if (e.type === "save") state.set(e.propertyId, true);
    if (e.type === "unsave") state.set(e.propertyId, false);
  }
  return [...state].filter(([, saved]) => saved).map(([id]) => id);
}

// ─── Writing ─────────────────────────────────────────────────────────────────

/** Record one investor action. Repeat views of the same deal within 30 minutes count once. */
export async function recordActivity(userId: string, type: ActivityType, propertyId: string) {
  const stored = (await readSigned<StoredEvent[]>(activityCookie(userId), userId)) ?? [];
  const now = new Date();
  const last = stored[0];
  if (
    type === "view" &&
    last?.t === "view" &&
    last.p === propertyId &&
    now.getTime() - Date.parse(last.a) < 30 * 60_000
  ) {
    return;
  }
  const next = [{ t: type, p: propertyId, a: now.toISOString() }, ...stored].slice(0, MAX_EVENTS);
  await writeSigned(activityCookie(userId), userId, next, {
    days: DAYS,
    maxChars: 2400,
    shrink: (list) => (list.length > 5 ? list.slice(0, -5) : null),
  });
}

export async function recordEnquiry(userId: string, e: Omit<Enquiry, "at" | "sample">) {
  const stored = (await readSigned<StoredEnquiry[]>(enquiryCookie(userId), userId)) ?? [];
  const entry: StoredEnquiry = {
    r: e.ref,
    p: e.propertyId,
    a: new Date().toISOString(),
    t: e.topics,
    m: e.message.slice(0, MESSAGE_CHARS),
    ...(e.when ? { w: e.when.slice(0, 60) } : {}),
    ...(e.via ? { v: e.via } : {}),
  };
  await writeSigned(enquiryCookie(userId), userId, [entry, ...stored].slice(0, MAX_ENQUIRIES), {
    days: DAYS,
    maxChars: 2400,
    shrink: (list) => (list.length > 1 ? list.slice(0, -1) : null),
  });
  await recordActivity(userId, "enquiry", e.propertyId);
}
