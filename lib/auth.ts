import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { readSavedMandate } from "./mandate";
import { homeFor } from "./roles";
import {
  REMEMBER_DAYS,
  SESSION_COOKIE,
  SESSION_HOURS,
  signSession,
  verifySession,
} from "./session-token";
import type { Role, User } from "./types";
import { findUserById } from "./users";

// Data Access Layer for authentication: every page and server action asks
// these functions who the user is. Never trust the browser for this.

/** remember = "Keep me signed in": 30 days instead of 8 hours. */
export async function createSession(user: User, remember = false) {
  const hours = remember ? REMEMBER_DAYS * 24 : SESSION_HOURS;
  const token = await signSession({ userId: user.id, role: user.role }, hours);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable by JavaScript in the browser
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: hours * 60 * 60,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * The logged-in user, or null. Cached per request so it is only read once.
 * An investor's edited mandate (lib/mandate.ts) replaces the stored one here,
 * so every page uses the latest version.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  const user = session ? findUserById(session.userId) : null;
  if (user?.role !== "investor") return user;
  const saved = await readSavedMandate(user.id);
  return saved ? { ...user, mandate: saved } : user;
});

/**
 * Use at the top of protected pages. Redirects to /login when logged out,
 * and to the user's own home when their role is not allowed here.
 */
export async function requireUser(allowed?: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (allowed && !allowed.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
