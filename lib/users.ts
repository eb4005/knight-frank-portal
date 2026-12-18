import "server-only";
import { scryptSync, timingSafeEqual } from "node:crypto";
import usersData from "@/data/users.json";
import { assetClassLabel, regionLabel } from "./taxonomy";
import type { User, UserRecord } from "./types";

// Demo user store. In production this would be a database plus an identity provider.
const users = usersData as UserRecord[];

/** Strip the password hash before a user leaves this module. */
function toUser({ passwordHash: _hash, ...user }: UserRecord): User {
  void _hash;
  return user;
}

export function findUserById(id: string): User | null {
  const record = users.find((u) => u.id === id);
  return record ? toUser(record) : null;
}

/** Checks email + password. Returns the user on success, null otherwise. */
export function verifyCredentials(email: string, password: string): User | null {
  const record = users.find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
  );
  if (!record) return null;

  const [salt, expectedHex] = record.passwordHash.split(":");
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  // Constant-time comparison avoids leaking information through timing.
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? toUser(record)
    : null;
}

/** Demo accounts shown on the login page (prototype only). */
export function listDemoAccounts() {
  return users.map(({ email, name, role, organisation, title, mandate }) => ({
    email,
    name,
    role,
    // One line under the name: the investor's firm and focus, or the staff title.
    detail:
      role === "investor" && mandate
        ? `${organisation} · ${mandate.regions.map(regionLabel).join(" & ")} ${mandate.assetClasses
            .map((a) => assetClassLabel(a, true).toLowerCase())
            .join(", ")}`
        : title,
  }));
}

export type DemoAccount = ReturnType<typeof listDemoAccounts>[number];

/** Every account, for the admin's User access page. */
export function listUsers(): User[] {
  return users.map(toUser);
}

export function listClientsOf(advisorId: string): User[] {
  return users.filter((u) => u.advisorId === advisorId).map(toUser);
}
