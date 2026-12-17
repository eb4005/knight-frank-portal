"use server";

import { revalidatePath } from "next/cache";
import { getEnquiries } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { getNdasFor, revokeNda } from "@/lib/nda";
import { clientsFor } from "@/lib/staff-data";
import { ndaKey, updateStaffReview } from "@/lib/staff-review";

// Advisor and admin actions on client items. Each one checks on the server
// that the user is staff and that the client is theirs.

async function staffFor(clientId: string) {
  const staff = await requireUser(["advisor", "admin"]);
  if (!clientsFor(staff).some((c) => c.id === clientId)) throw new Error("Not your client");
  return staff;
}

function refresh(clientId: string) {
  revalidatePath("/staff");
  revalidatePath(`/staff/clients/${clientId}`);
}

/** Mark an enquiry as handled, or reopen it. */
export async function setEnquiryHandled(clientId: string, ref: string, handled: boolean) {
  await staffFor(clientId);
  if (!(await getEnquiries(clientId)).some((e) => e.ref === ref)) return;
  await updateStaffReview((r) => {
    if (handled) r.handled[ref] = new Date().toISOString();
    else delete r.handled[ref];
  });
  refresh(clientId);
}

/** Confirm an NDA after review. (The demo approves NDAs at once; this records the advisor's check.) */
export async function confirmNda(clientId: string, propertyId: string) {
  await staffFor(clientId);
  if (!(propertyId in (await getNdasFor(clientId)))) return;
  await updateStaffReview((r) => {
    r.ndaConfirmed[ndaKey(clientId, propertyId)] = new Date().toISOString();
  });
  refresh(clientId);
}

/** Withdraw a client's access to a confidential deal: it locks again for them. */
export async function withdrawNda(clientId: string, propertyId: string) {
  await staffFor(clientId);
  await revokeNda(clientId, propertyId);
  await updateStaffReview((r) => {
    delete r.ndaConfirmed[ndaKey(clientId, propertyId)];
  });
  refresh(clientId);
}
