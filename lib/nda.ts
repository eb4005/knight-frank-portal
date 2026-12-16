import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { getKey } from "./session-token";
import type { User } from "./types";

// Which confidential deals an investor has signed an NDA for.
// Demo: kept in a signed, httpOnly cookie per user (30 days), so the server can
// trust it and unlock details without a database, and it can't be edited in
// the browser. Production: a database record with the signed NDA document,
// timestamp and audit trail, and optional advisor approval.

const NDA_DAYS = 30;
const cookieName = (userId: string) => `kf_nda_${userId}`;

/** Property id → date signed (ISO). */
export type NdaRecord = Record<string, string>;

export async function getNdas(user: User): Promise<NdaRecord> {
  const token = (await cookies()).get(cookieName(user.id))?.value;
  if (!token) return {};
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    if (payload.sub !== user.id || typeof payload.ndas !== "object" || !payload.ndas) return {};
    return payload.ndas as NdaRecord;
  } catch {
    return {}; // tampered or expired: treat as no NDAs
  }
}

export async function recordNda(user: User, propertyId: string) {
  const ndas = { ...(await getNdas(user)), [propertyId]: new Date().toISOString() };
  const token = await new SignJWT({ ndas })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${NDA_DAYS}d`)
    .sign(getKey());
  (await cookies()).set(cookieName(user.id), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: NDA_DAYS * 24 * 60 * 60,
  });
}

/** Can this user see the full details of this property? */
export function canSeeDetails(
  user: User,
  p: { id: string; confidential: boolean },
  ndas: NdaRecord,
) {
  return !p.confidential || user.role !== "investor" || p.id in ndas;
}
