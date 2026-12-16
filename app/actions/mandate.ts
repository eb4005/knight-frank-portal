"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseMandate, saveMandate } from "@/lib/mandate";

export type MandateState = { ok?: boolean; error?: string } | undefined;

/** Saves the investor's edited mandate (Overview → Edit). */
export async function updateMandate(_prev: MandateState, form: FormData): Promise<MandateState> {
  const user = await requireUser(["investor"]);
  const mandate = parseMandate({
    regions: form.getAll("regions"),
    assetClasses: form.getAll("assetClasses"),
    dealSizeMin: form.get("dealSizeMin"),
    dealSizeMax: form.get("dealSizeMax"),
    currency: form.get("currency"),
    minYield: form.get("minYield"),
    freeholdOnly: form.get("freeholdOnly"),
    strategy: user.mandate?.strategy,
  });
  if (!mandate) return { error: "Choose at least one region and one asset class." };
  await saveMandate(user.id, mandate);
  // Recommendations, match counts and "fits mandate" notes all change.
  revalidatePath("/", "layout");
  return { ok: true };
}
