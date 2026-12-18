"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { type EnquiryState, submitEnquiry } from "@/lib/enquiries";

/** A general message to the investor's own advisor, not about one property. */
export async function contactAdvisor(_prev: EnquiryState, form: FormData): Promise<EnquiryState> {
  const user = await requireUser(["investor"]);
  const result = await submitEnquiry(user, "", form);
  if (result?.ok) revalidatePath("/enquiries");
  return result;
}
