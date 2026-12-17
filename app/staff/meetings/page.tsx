import type { Metadata } from "next";
import { MeetingCard } from "@/components/meetings/meeting-card";
import { EmptyNote, SectionTitle } from "@/components/staff/staff-ui";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireUser } from "@/lib/auth";
import { meetingGroup } from "@/lib/meetings";
import { clientFiles, propertyIndex } from "@/lib/staff-data";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Meetings | Knight Frank" };

const GROUPS = [
  { id: "pending", title: "Pending", empty: "No meeting requests waiting for you." },
  { id: "upcoming", title: "Upcoming", empty: "No confirmed meetings coming up." },
  { id: "awaiting-investor", title: "Awaiting investor", empty: "No proposals waiting for an investor's answer." },
  { id: "past", title: "Past", empty: "No past meetings recorded." },
] as const;

// Every meeting request from assigned investors, grouped by what happens next.
export default async function MeetingsPage() {
  const user = await requireUser(["advisor", "admin"]);
  const [files, properties] = await Promise.all([clientFiles(user), propertyIndex()]);
  const all = files.flatMap((f) => f.meetings);
  const people = new Map([user, ...files.map((f) => f.client)].map((u) => [u.id, u]));
  for (const m of all) if (!people.has(m.advisorId)) { const a = findUserById(m.advisorId); if (a) people.set(a.id, a); }

  return (
    <StaffShell
      user={user}
      title="Meetings"
      intro="Requests from your investors, shown in their time zone and London time. Decisions appear in the investor's portal; no email or calendar invite is sent from this prototype."
    >
      <div className="space-y-10">
        {GROUPS.map((g) => {
          const list = all
            .filter((m) => meetingGroup(m) === g.id)
            .sort((a, b) => (g.id === "past" ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
          return (
            <section key={g.id} data-group={g.id} aria-labelledby={`g-${g.id}`}>
              <SectionTitle aside={`${list.length}`}>
                <span id={`g-${g.id}`}>{g.title}</span>
              </SectionTitle>
              {list.length ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {list.map((m) => (
                    <MeetingCard key={m.id} m={m} viewer={user} people={people} property={m.propertyId ? properties.get(m.propertyId) : undefined} />
                  ))}
                </div>
              ) : (
                <EmptyNote>{g.empty}</EmptyNote>
              )}
            </section>
          );
        })}
      </div>
    </StaffShell>
  );
}
