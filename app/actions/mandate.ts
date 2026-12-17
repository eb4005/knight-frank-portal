"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseMandate, saveMandate } from "@/lib/mandate";
import { recordMandateChange } from "@/lib/mandate-history";

export type MandateState = { ok?: boolean; unchanged?: boolean; error?: string } | undefined;

/** Saves the investor's edited mandate (Overview → Edit) and records what changed. */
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
  try {
    // A save that changes nothing (or a repeated click) is not a new version.
    const change = await recordMandateChange(user.id, user.id, user.mandate, mandate);
    if (!change) return { ok: true, unchanged: true };
    await saveMandate(user.id, mandate);
  } catch {
    return { error: "Your mandate couldn't be saved. Nothing was changed; please try again." };
  }
  // Matches, counts, badges, sorting and the advisor's view all read the saved mandate.
  revalidatePath("/", "layout");
  return { ok: true };
}
