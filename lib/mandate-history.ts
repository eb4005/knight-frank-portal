import "server-only";
import { formatMoney } from "./format";
import { readSigned, writeSigned } from "./signed-cookie";
import { assetClassLabel, regionLabel } from "./taxonomy";
import type { Mandate } from "./types";

// Every meaningful mandate change, newest first: who changed it, when, and the
// before and after value of each field that changed. Saves that change nothing
// are not recorded. History starts with the first change saved after this was
// added: earlier versions were never stored, so none are inferred.
//
// Prototype: a signed, httpOnly cookie per investor (lib/signed-cookie.ts), on
// this browser, like the rest of the activity record. Production: an
// append-only table.

export type MandateField = "regions" | "assetClasses" | "dealSize" | "minYield" | "freeholdOnly" | "strategy";
export type MandateChange = {
  version: number;
  at: string; // ISO, UTC
  actorId: string;
  changes: { field: MandateField; before: string; after: string }[];
};

const KEEP = 12;
const cookieName = (userId: string) => `kf_mhist_${userId}`;

export const FIELD_LABEL: Record<MandateField, string> = {
  regions: "Regions",
  assetClasses: "Asset classes",
  dealSize: "Deal size",
  minYield: "Minimum yield",
  freeholdOnly: "Tenure",
  strategy: "Strategy",
};

/** Each field as the investor would read it, so a change shows as "Europe → Europe, UK". */
function describe(m: Mandate | undefined): Record<MandateField, string> {
  if (!m) return { regions: "Not set", assetClasses: "Not set", dealSize: "Any", minYield: "Any", freeholdOnly: "Any tenure", strategy: "Not set" };
  const money = (v: number) => formatMoney(v * 1e6, m.currency);
  return {
    regions: m.regions.map(regionLabel).join(", ") || "Not set",
    assetClasses: m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") || "Not set",
    dealSize:
      m.dealSizeMin != null || m.dealSizeMax != null
        ? `${m.dealSizeMin != null ? money(m.dealSizeMin) : "Any"} – ${m.dealSizeMax != null ? money(m.dealSizeMax) : "Any"}`
        : "Any",
    minYield: m.minYield != null ? `${m.minYield}%` : "Any",
    freeholdOnly: m.freeholdOnly ? "Freehold only" : "Any tenure",
    strategy: m.strategy ?? "Not set",
  };
}

/** The fields that differ, with before and after values. Empty when nothing changed. */
export function diffMandate(before: Mandate | undefined, after: Mandate) {
  const a = describe(before);
  const b = describe(after);
  return (Object.keys(b) as MandateField[]).filter((k) => a[k] !== b[k]).map((field) => ({ field, before: a[field], after: b[field] }));
}

export async function getMandateHistory(userId: string): Promise<MandateChange[]> {
  return (await readSigned<MandateChange[]>(cookieName(userId), userId)) ?? [];
}

/** Appends one change event. Returns it, or null when the save changed nothing. */
export async function recordMandateChange(userId: string, actorId: string, before: Mandate | undefined, after: Mandate) {
  const changes = diffMandate(before, after);
  if (!changes.length) return null;
  const history = await getMandateHistory(userId);
  const event: MandateChange = { version: (history[0]?.version ?? 0) + 1, at: new Date().toISOString(), actorId, changes };
  await writeSigned(cookieName(userId), userId, [event, ...history].slice(0, KEEP), {
    days: 365,
    maxChars: 2400,
    shrink: (list) => (list.length > 1 ? list.slice(0, -1) : null),
  });
  return event;
}
