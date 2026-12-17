import type { Metadata } from "next";
import { InvestorTable } from "@/components/staff/dashboard-ui";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireUser } from "@/lib/auth";
import { clientFiles } from "@/lib/staff-data";

export const metadata: Metadata = { title: "Investors | Knight Frank" };

// The searchable directory of the investors this advisor looks after (admins: all).
export default async function InvestorsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(["advisor", "admin"]);
  const q = (await searchParams).q;
  const files = await clientFiles(user);
  return (
    <StaffShell user={user} title="Investors" intro="Each investor's current mandate and recorded activity. Open a profile for their full history.">
      <InvestorTable files={files} query={typeof q === "string" ? q : ""} action="/staff/investors" />
    </StaffShell>
  );
}
