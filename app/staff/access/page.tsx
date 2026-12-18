import type { Metadata } from "next";
import { type Account, UserDirectory } from "@/components/admin/user-directory";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireUser } from "@/lib/auth";
import { listClientsOf, listUsers } from "@/lib/users";

export const metadata: Metadata = { title: "User access | Knight Frank" };

// Who can sign in and what they can open (admins only). It is a directory, not
// a control panel: accounts come from a fixed file, so nothing here can add,
// suspend or remove one until there is a user database.
export default async function AccessPage() {
  const user = await requireUser(["admin"]);
  const users = listUsers();
  const accounts: Account[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    title: u.title,
    organisation: u.organisation,
    email: u.email,
    role: u.role,
    ...(u.role === "investor" ? { advisor: users.find((a) => a.id === u.advisorId)?.name ?? null } : {}),
    ...(u.role === "advisor" ? { clients: listClientsOf(u.id).map((c) => c.name) } : {}),
  }));
  return (
    <StaffShell user={user} title="User access" intro="Everyone who can sign in, and what their role can open. Accounts are fixed in this prototype, so this page is for viewing only.">
      <UserDirectory accounts={accounts} />
    </StaffShell>
  );
}
