import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { getKey } from "./session-token";
import { ASSET_CLASSES, REGIONS, type AssetClassId, type RegionId } from "./taxonomy";
import type { Mandate } from "./types";

// An investor's edited mandate. Demo: a signed, httpOnly cookie per user
// (1 year), the same approach as the NDA record. It overrides the mandate in
// data/users.json, so recommendations and "fits mandate" notes follow the
// investor's latest answers. Production: saved to the investor's profile in
// the database, visible to their advisor.

const MANDATE_DAYS = 365;
const cookieName = (userId: string) => `kf_mandate_${userId}`;

/** The investor's saved mandate, or null if they haven't edited it. */
export async function readSavedMandate(userId: string): Promise<Mandate | null> {
  const token = (await cookies()).get(cookieName(userId))?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    if (payload.sub !== userId) return null;
    return parseMandate(payload.mandate);
  } catch {
    return null; // tampered or expired: fall back to the stored mandate
  }
}

export async function saveMandate(userId: string, mandate: Mandate) {
  const token = await new SignJWT({ mandate })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MANDATE_DAYS}d`)
    .sign(getKey());
  (await cookies()).set(cookieName(userId), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MANDATE_DAYS * 24 * 60 * 60,
  });
}

const REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));
const ASSET_IDS = new Set<string>(ASSET_CLASSES.map((a) => a.id));
const CURRENCIES = new Set(["EUR", "GBP", "USD"]);

/** Validates untrusted input into a Mandate (anything unknown is dropped). */
export function parseMandate(raw: unknown): Mandate | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown, allowed: Set<string>) =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && allowed.has(x)))] : [];
  const num = (v: unknown, max: number) => {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
    return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
  };
  const regions = list(r.regions, REGION_IDS) as RegionId[];
  const assetClasses = list(r.assetClasses, ASSET_IDS) as AssetClassId[];
  if (!regions.length || !assetClasses.length) return null;
  let dealSizeMin = num(r.dealSizeMin, 100_000);
  let dealSizeMax = num(r.dealSizeMax, 100_000);
  if (dealSizeMin != null && dealSizeMax != null && dealSizeMin > dealSizeMax) {
    [dealSizeMin, dealSizeMax] = [dealSizeMax, dealSizeMin];
  }
  return {
    regions,
    assetClasses,
    dealSizeMin,
    dealSizeMax,
    currency: (CURRENCIES.has(String(r.currency)) ? r.currency : "USD") as Mandate["currency"],
    minYield: num(r.minYield, 30),
    freeholdOnly: r.freeholdOnly === true || r.freeholdOnly === "on",
    ...(typeof r.strategy === "string" && r.strategy.trim() && { strategy: r.strategy.trim().slice(0, 80) }),
  };
}
