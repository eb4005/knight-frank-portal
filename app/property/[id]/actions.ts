"use server";

import { revalidatePath } from "next/cache";
import { recordActivity } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { type EnquiryState, submitEnquiry } from "@/lib/enquiries";
import { recordNda } from "@/lib/nda";
import { getProperty } from "@/lib/properties";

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

/** Send an enquiry about a property to the investor's Knight Frank advisor. */
export async function sendEnquiry(
  propertyId: string,
  _prev: EnquiryState,
  form: FormData,
): Promise<EnquiryState> {
  const user = await requireUser(["investor"]);
  const p = await getProperty(propertyId);
  if (!p) return { ok: false, error: "This opportunity is no longer available." };

  return submitEnquiry(user, p.id, form);
}
