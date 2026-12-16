// Signing and verifying the session token (a JWT signed with AUTH_SECRET).
// getKey() is also used to sign the NDA record (lib/nda.ts).
// Kept free of Next.js request APIs so both proxy.ts and server code can use it.
import { jwtVerify, SignJWT } from "jose";
import type { Role } from "./types";

export const SESSION_COOKIE = "kf_session";
export const SESSION_HOURS = 8;
/** "Keep me signed in" on the sign-in page. */
export const REMEMBER_DAYS = 30;

export type SessionPayload = {
  userId: string;
  role: Role;
};

export function getKey() {
  const secret =
    process.env.AUTH_SECRET ??
    // Local development only: production must set AUTH_SECRET (Vercel env var).
    (process.env.NODE_ENV !== "production"
      ? "dev-only-insecure-secret-do-not-use-in-production"
      : undefined);
  if (!secret) throw new Error("AUTH_SECRET environment variable is not set");
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload, hours = SESSION_HOURS) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${hours}h`)
    .sign(getKey());
}

/** Returns the payload if the token is genuine and unexpired, otherwise null. */
export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.userId !== "string" || typeof payload.role !== "string")
      return null;
    return { userId: payload.userId, role: payload.role as Role };
  } catch {
    return null; // tampered, expired or signed with another secret
  }
}
