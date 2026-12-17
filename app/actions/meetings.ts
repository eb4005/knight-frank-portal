"use server";

import { revalidatePath } from "next/cache";
import { getEnquiries } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { canSeeDetails, getNdas } from "@/lib/nda";
import {
  DURATIONS,
  MeetingError,
  advisorRespond,
  cancelMeeting,
  investorRespond,
  proposeForCallback,
  requestMeeting,
} from "@/lib/meetings";
import { getProperty } from "@/lib/properties";
import { clientsFor } from "@/lib/staff-data";
import { ADVISOR_TZ, isTimeZone, zonedToUtc } from "@/lib/time";
import { findUserById, listClientsOf } from "@/lib/users";

// Meeting actions. The server decides who the parties are (from the session
// and the investor's assigned advisor); nothing from the form is trusted for that.

export type MeetingState = { ok?: boolean; error?: string; id?: string } | undefined;

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function run(fn: () => Promise<unknown>): Promise<MeetingState> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof MeetingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

function readSlot(form: FormData, tz: string) {
  const start = zonedToUtc(text(form.get("date"), 10), text(form.get("time"), 5), tz);
  if (!start) throw new MeetingError("Enter a valid date and time.");
  return start;
}

const readDuration = (form: FormData) => {
  const d = Number(form.get("duration"));
  return (DURATIONS as readonly number[]).includes(d) ? d : 30;
};

/** Investor: request a meeting at a specific time (after reviewing it). */
export async function requestMeetingAction(_prev: MeetingState, form: FormData): Promise<MeetingState> {
  const user = await requireUser(["investor"]);
  return run(async () => {
    const tz = text(form.get("tz"), 60);
    if (!isTimeZone(tz)) throw new MeetingError("Choose a time zone.");
    const start = readSlot(form, tz);
    let propertyId: string | undefined;
    const pid = text(form.get("propertyId"), 120);
    if (pid) {
      const p = await getProperty(pid);
      if (!p || p.status === "archived") throw new MeetingError("That opportunity is no longer available.");
      // A confidential deal is only referenced once the investor may see it.
      if (canSeeDetails(user, p, await getNdas(user))) propertyId = p.id;
    }
    const topic = form.get("topic") === "viewing" && propertyId ? "viewing" : "call";
    await requestMeeting(user, listClientsOf(user.advisorId ?? ""), {
      start,
      tz,
      durationMin: readDuration(form),
      topic,
      propertyId,
      message: text(form.get("message"), 280) || undefined,
    });
  });
}

/** Investor: accept or decline the advisor's proposed time. */
export async function investorRespondAction(id: string, version: number, accept: boolean): Promise<MeetingState> {
  const user = await requireUser(["investor"]);
  return run(() => investorRespond(user, listClientsOf(user.advisorId ?? ""), id, version, accept));
}

/** Investor or advisor: cancel an upcoming confirmed meeting. */
export async function cancelMeetingAction(investorId: string, id: string, version: number): Promise<MeetingState> {
  const user = await requireUser(["investor", "advisor"]);
  if (user.role === "investor" && user.id !== investorId) return { error: "Not your meeting." };
  if (user.role === "advisor" && !clientsFor(user).some((c) => c.id === investorId)) return { error: "Not your client." };
  return run(() => cancelMeeting(user, investorId, id, version));
}

/** Advisor: accept, decline or propose another time for a pending request. */
export async function advisorRespondAction(_prev: MeetingState, form: FormData): Promise<MeetingState> {
  const advisor = await requireUser(["advisor"]);
  const investorId = text(form.get("investorId"), 40);
  const clients = clientsFor(advisor);
  if (!clients.some((c) => c.id === investorId)) return { error: "Not your client." };
  const action = form.get("action");
  if (action !== "accept" && action !== "decline" && action !== "propose") return { error: "Unknown action." };
  return run(async () => {
    const start = action === "propose" ? readSlot(form, ADVISOR_TZ) : undefined;
    await advisorRespond(advisor, clients, investorId, text(form.get("id"), 20), Number(form.get("version")), action, {
      start,
      message: text(form.get("message"), 280) || undefined,
    });
  });
}

/** Advisor: answer a callback request (no time given) by proposing a slot. */
export async function proposeForCallbackAction(_prev: MeetingState, form: FormData): Promise<MeetingState> {
  const advisor = await requireUser(["advisor"]);
  const investor = findUserById(text(form.get("investorId"), 40));
  const clients = clientsFor(advisor);
  if (!investor || !clients.some((c) => c.id === investor.id)) return { error: "Not your client." };
  const ref = text(form.get("ref"), 20);
  return run(async () => {
    const enquiry = (await getEnquiries(investor.id)).find((e) => e.ref === ref && !e.sample);
    if (!enquiry) throw new MeetingError("That request no longer exists.");
    await proposeForCallback(advisor, clients, investor, enquiry, {
      start: readSlot(form, ADVISOR_TZ),
      tz: ADVISOR_TZ,
      durationMin: readDuration(form),
      message: text(form.get("message"), 280) || undefined,
    });
  });
}
