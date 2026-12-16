import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { homeFor } from "./roles";
import {
  SESSION_COOKIE,
  SESSION_HOURS,
  signSession,
  verifySession,
} from "./session-token";
import type { Role, User } from "./types";
import { findUserById } from "./users";

// Data Access Layer for authentication: every page and server action asks
// these functions who the user is. Never trust the browser for this.

export async function createSession(user: User) {
  const token = await signSession({ userId: user.id, role: user.role });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable by JavaScript in the browser
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The logged-in user, or null. Cached per request so it is only read once. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  return session ? findUserById(session.userId) : null;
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
