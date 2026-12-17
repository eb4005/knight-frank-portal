"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { recordActivity, recordEnquiry } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { recordNda } from "@/lib/nda";
import { getProperty } from "@/lib/properties";
import { findUserById } from "@/lib/users";

// Investor actions on a property page. Each one re-checks who the user is on
// the server; the buttons in the browser are only a convenience.

export type NdaState = { error?: string } | undefined;

/** Sign the NDA for a confidential deal. In the demo it is approved at once. */
export async function signNda(propertyId: string, _prev: NdaState, form: FormData): Promise<NdaState> {
  const user = await requireUser(["investor"]);
  const p = await getProperty(propertyId);
  if (!p || !p.confidential) return { error: "This opportunity does not need an NDA." };

  const signature = String(form.get("signature") ?? "").trim();
  if (form.get("agree") !== "on") return { error: "Please confirm you agree to the terms." };
  if (signature.toLowerCase() !== user.name.toLowerCase()) {
    return { error: `Type your full name (${user.name}) to sign.` };
  }

  // Production: store the signed NDA with timestamp, IP and document version,
  // notify the advisor, and optionally wait for their approval.
  await recordNda(user, p.id);
  await recordActivity(user.id, "nda", p.id);
  revalidatePath(`/property/${p.id}`);
  return undefined;
}

export type EnquiryState =
  | { ok: true; reference: string; advisor: { name: string; title: string; phone?: string } }
  | { ok: false; error: string }
  | undefined;

const TOPICS = ["viewing", "pricing", "call", "documents"] as const;

/** Send an enquiry about a property to the investor's Knight Frank advisor. */
export async function sendEnquiry(
  propertyId: string,
  _prev: EnquiryState,
  form: FormData,
): Promise<EnquiryState> {
  const user = await requireUser(["investor"]);
  const p = await getProperty(propertyId);
  if (!p) return { ok: false, error: "This opportunity is no longer available." };

  const topics = form.getAll("topic").filter((t): t is (typeof TOPICS)[number] =>
    TOPICS.includes(t as (typeof TOPICS)[number]),
  );
  const message = String(form.get("message") ?? "").trim();
  if (!topics.length && !message) {
    return { ok: false, error: "Choose what you'd like to discuss, or write a message." };
  }
  if (message.length > 2000) return { ok: false, error: "Please keep the message under 2,000 characters." };

  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const reference = `ENQ-${randomBytes(3).toString("hex").toUpperCase()}`;

  // Saved for the advisor's enquiries list (lib/activity.ts). Production: also
  // email the advisor.
  await recordEnquiry(user.id, { ref: reference, propertyId: p.id, topics, message });
  return {
    ok: true,
    reference,
    advisor: advisor
      ? { name: advisor.name, title: advisor.title, phone: advisor.phone }
      : { name: "The Knight Frank Capital Markets team", title: "" },
  };
}
