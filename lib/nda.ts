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
  return getNdasFor(user.id);
}

/** NDAs of any investor, by id (staff use this for the NDA register). */
export async function getNdasFor(userId: string): Promise<NdaRecord> {
  const token = (await cookies()).get(cookieName(userId))?.value;
  if (!token) return {};
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    if (payload.sub !== userId || typeof payload.ndas !== "object" || !payload.ndas) return {};
    return payload.ndas as NdaRecord;
  } catch {
    return {}; // tampered or expired: treat as no NDAs
  }
}

export async function recordNda(user: User, propertyId: string) {
  await writeNdas(user.id, { ...(await getNdas(user)), [propertyId]: new Date().toISOString() });
}

/** Staff withdraw an investor's access to a confidential deal. */
export async function revokeNda(userId: string, propertyId: string) {
  const ndas = await getNdasFor(userId);
  delete ndas[propertyId];
  await writeNdas(userId, ndas);
}

async function writeNdas(userId: string, ndas: NdaRecord) {
  const token = await new SignJWT({ ndas })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${NDA_DAYS}d`)
    .sign(getKey());
  (await cookies()).set(cookieName(userId), token, {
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
