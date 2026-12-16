import type { Role } from "./types";

/** Where each role lands after logging in. */
export function homeFor(role: Role) {
  return role === "investor" ? "/" : "/staff";
}

export const isStaff = (role: Role) => role === "advisor" || role === "admin";

export const ROLE_LABEL: Record<Role, string> = {
  investor: "Investor",
  advisor: "Knight Frank Advisor",
  admin: "Knight Frank Admin",
};
