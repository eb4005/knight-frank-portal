import type { Metadata } from "next";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { MeetingCard } from "@/components/meetings/meeting-card";
import { RequestMeetingDialog } from "@/components/meetings/meeting-forms";
import { PageBar } from "@/components/page-bar";
import { requireUser } from "@/lib/auth";
import { getMeetings, meetingGroup } from "@/lib/meetings";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "My meetings | Knight Frank" };

const GROUPS = [
  { id: "awaiting-investor", title: "Needs your answer" },
  { id: "pending", title: "Waiting for your advisor" },
  { id: "upcoming", title: "Upcoming" },
  { id: "past", title: "Past and closed" },
] as const;

// The investor's meetings with their advisor (opened from the account menu).
export default async function MeetingsPage() {
  const user = await requireUser(["investor"]);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const [meetings, properties, ndas] = await Promise.all([getMeetings(user.id), getProperties(), getNdas(user)]);
  const people = new Map([user, ...(advisor ? [advisor] : [])].map((u) => [u.id, u]));
  const visible = (id?: string) => {
    const p = id ? properties.find((x) => x.id === id) : undefined;
    return p && canSeeDetails(user, p, ndas) ? p : undefined;
  };

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "My meetings" }]} />
      <main data-investor-meetings className="mx-auto w-full max-w-[1100px] flex-1 px-5 py-12 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {advisor && <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">With {advisor.name}</p>}
            <h1 className="mt-2 font-heading text-[40px] leading-tight text-ink">My meetings</h1>
          </div>
          {advisor && <RequestMeetingDialog advisorName={advisor.name} />}
        </div>
        {!meetings.length ? (
          <p className="mt-8 rounded-[6px] border border-line bg-[#faf9f6] px-5 py-6 text-sm text-muted-foreground">
            No meetings yet.{" "}
            {advisor
              ? `Request one with ${advisor.name.split(" ")[0]} here, or from Speak to Knight Frank on any property. Nothing is booked until it is accepted.`
              : "Your advisor will appear here once one is assigned."}
          </p>
        ) : (
          GROUPS.map((g) => {
            const list = meetings
              .filter((x) => meetingGroup(x) === g.id)
              .sort((a, b) => (g.id === "past" ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
            if (!list.length) return null;
            return (
              <section key={g.id} data-group={g.id} className="mt-10">
                <h2 className="font-heading text-[22px] text-ink">
                  {g.title} <span className="font-sans text-sm text-muted-foreground">({list.length})</span>
                </h2>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  {list.map((x) => (
                    <MeetingCard key={x.id} m={x} viewer={user} people={people} property={visible(x.propertyId)} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
