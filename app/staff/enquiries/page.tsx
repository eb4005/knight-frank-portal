import type { Metadata } from "next";
import Link from "next/link";
import { ProposeForCallback } from "@/components/meetings/meeting-forms";
import { EnquiryList, NdaRegister, SectionTitle } from "@/components/staff/staff-ui";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireUser } from "@/lib/auth";
import { clientFiles, propertyIndex } from "@/lib/staff-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Enquiries | Knight Frank" };

// All enquiries from assigned investors (property forms and calls requested
// through the assistant), plus the NDA register. A callback with no time is
// not a meeting: the advisor can answer it by proposing one.
export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(["advisor", "admin"]);
  const onlyOpen = (await searchParams).status === "open";
  const [files, properties] = await Promise.all([clientFiles(user), propertyIndex()]);
  const all = files
    .flatMap((f) => f.enquiries.map((e) => ({ ...e, client: f.client, meeting: f.meetings.find((m) => m.enquiryRef === e.ref) })))
    .sort((a, b) => Number(!!a.handledAt) - Number(!!b.handledAt) || b.at.localeCompare(a.at));
  const shown = onlyOpen ? all.filter((e) => !e.handledAt) : all;
  const ndas = files
    .flatMap((f) => f.ndas.map((n) => ({ ...n, client: f.client })))
    .sort((a, b) => Number(!!a.confirmedAt) - Number(!!b.confirmedAt) || b.signedAt.localeCompare(a.signedAt));
  const tab = (active: boolean) => cn("rounded-[4px] px-3 py-1.5", active ? "bg-ink text-white" : "text-ink hover:bg-white");

  return (
    <StaffShell user={user} title="Enquiries" intro="Marking an enquiry as handled records that you followed it up; it does not accept or book anything.">
      <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="enq">
          <SectionTitle
            aside={
              <nav aria-label="Filter" className="inline-flex rounded-[6px] bg-[#f1efe9] p-1 text-[12.5px]">
                <Link href="/staff/enquiries?status=open" aria-current={onlyOpen ? "true" : undefined} className={tab(onlyOpen)}>
                  Open ({all.filter((e) => !e.handledAt).length})
                </Link>
                <Link href="/staff/enquiries" aria-current={!onlyOpen ? "true" : undefined} className={tab(!onlyOpen)}>
                  All ({all.length})
                </Link>
              </nav>
            }
          >
            <span id="enq">{onlyOpen ? "Open enquiries" : "All enquiries"}</span>
          </SectionTitle>
          <EnquiryList
            enquiries={shown}
            properties={properties}
            empty={onlyOpen ? "No open enquiries." : "No enquiries yet."}
            extra={(e) => {
              const wantsCall = e.topics.includes("call") || e.topics.includes("viewing");
              const linked = all.find((x) => x.ref === e.ref)?.meeting;
              if (linked) return <p className="text-[13px] text-muted-foreground">Time proposed: see meeting {linked.id} in Meetings.</p>;
              if (!wantsCall || e.sample || e.handledAt || user.role !== "advisor") return null;
              return <ProposeForCallback investorId={e.client.id} enquiryRef={e.ref} firstName={e.client.name.split(" ")[0]} />;
            }}
          />
        </section>
        <section id="ndas" aria-labelledby="nda-title" className="scroll-mt-24">
          <SectionTitle aside={`${ndas.filter((n) => !n.confirmedAt).length} to confirm`}>
            <span id="nda-title">NDA register</span>
          </SectionTitle>
          <NdaRegister ndas={ndas} properties={properties} />
        </section>
      </div>
    </StaffShell>
  );
}
