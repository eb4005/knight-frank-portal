"use server";

import { redirect } from "next/navigation";
import { createSession, deleteSession } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { verifyCredentials } from "@/lib/users";

export type LoginState = { error?: string; email?: string } | undefined;

const DEMO_PASSWORD = "demo123";

/** Runs on the server when the login form is submitted. */
export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  // One-click demo buttons submit `demo=<email>` and use the shared demo password.
  const demoEmail = formData.get("demo");
  const email = String(demoEmail ?? formData.get("email") ?? "").trim();
  const password = demoEmail
    ? DEMO_PASSWORD
    : String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password.", email };
  }

  const user = verifyCredentials(email, password);
  if (!user) {
    // Same message for an unknown email and a wrong password, so attackers can't probe accounts.
    return { error: "Email or password is incorrect.", email };
  }

  await createSession(user, formData.get("remember") === "on");
  redirect(homeFor(user.role));
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
