import type { Metadata } from "next";
import Link from "next/link";
import { contactAdvisor } from "@/app/actions/enquiries";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { MandateEditor } from "@/components/dashboard/mandate-editor";
import { MandateSummary } from "@/components/mandate-summary";
import { RequestMeetingDialog } from "@/components/meetings/meeting-forms";
import { EnquiryDialog } from "@/components/property/enquiry-dialog";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import type { User } from "@/lib/types";
import { findUserById, listClientsOf } from "@/lib/users";

export const metadata: Metadata = { title: "My profile | Knight Frank" };

const CARD = "rounded-[6px] border border-line bg-white p-6 md:p-7";
const initials = (name: string) => name.split(" ").map((n) => n[0]).slice(0, 2).join("");

// Who you are on the portal, for every role. Account details are read-only
// (they come from the user record); an investor can edit their mandate here.
export default async function ProfilePage() {
  const user = await requireUser(["investor", "advisor", "admin"]);
  const investor = user.role === "investor";
  const advisor = investor && user.advisorId ? findUserById(user.advisorId) : null;

  const details: [string, React.ReactNode][] = [
    ["Position", user.title],
    ["Organisation", user.organisation],
    ["Email", user.email],
    ...(user.phone ? [["Direct line", user.phone] as [string, string]] : []),
    ["Account type", ROLE_LABEL[user.role]],
    ...(user.role === "advisor" ? [["Assigned investors", listClientsOf(user.id).length] as [string, number]] : []),
  ];

  return (
    <>
      <AppHeader user={user} />
      <main data-profile className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto w-full max-w-[1320px] px-5 pb-16 pt-10 md:px-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{investor ? user.organisation : ROLE_LABEL[user.role]}</p>
          <h1 className="mt-2 text-[34px] leading-tight text-ink md:text-[40px]">My profile</h1>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.45fr_1fr]">
            <div className="space-y-6">
              <section aria-labelledby="account-name" className={CARD}>
                <div className="flex items-center gap-4">
                  <Initials name={user.name} />
                  <h2 id="account-name" className="text-[26px] leading-tight text-ink">
                    {user.name}
                  </h2>
                </div>
                <dl className="mt-5 divide-y divide-line border-t border-line text-[14px]">
                  {details.map(([label, value]) => (
                    <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3.5">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="break-words text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {investor && (
                <section id="mandate" aria-labelledby="mandate-title" className={`${CARD} scroll-mt-24`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 id="mandate-title" className="text-[24px] text-ink">
                      Investment mandate
                    </h2>
                    {user.mandate && <MandateEditor mandate={user.mandate} onLight />}
                  </div>
                  {user.mandate ? (
                    <MandateSummary m={user.mandate} className="mt-4 border-t border-line text-[14px] [&>div]:px-0" />
                  ) : (
                    <p className="mt-3 text-[14px] text-muted-foreground">No mandate recorded yet.</p>
                  )}
                </section>
              )}
            </div>

            <div className="space-y-6">
              {investor && <RelationshipManager advisor={advisor} />}
              <Shortcuts role={user.role} />
            </div>
          </div>
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}

function Initials({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#f1efe9] text-[15px] font-medium text-ink">
      {initials(name)}
    </span>
  );
}

/** The investor's assigned advisor, from their own record. */
function RelationshipManager({ advisor }: { advisor: User | null }) {
  return (
    <section data-relationship-manager aria-labelledby="rm-title" className={CARD}>
      <p id="rm-title" className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        Your relationship manager
      </p>
      {advisor ? (
        <>
          <div className="mt-4 flex items-center gap-4">
            <Initials name={advisor.name} />
            <div className="min-w-0">
              <h2 className="text-[22px] leading-tight text-ink">{advisor.name}</h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{advisor.title}</p>
            </div>
          </div>
          <dl className="mt-5 space-y-2 border-t border-line pt-4 text-[14px]">
            <div className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-muted-foreground">Email</dt>
              <dd>
                <a href={`mailto:${advisor.email}`} className="text-ink underline-offset-4 hover:text-crimson hover:underline">
                  {advisor.email}
                </a>
              </dd>
            </div>
            {advisor.phone && (
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-muted-foreground">Direct line</dt>
                <dd>
                  <a href={`tel:${advisor.phone.replace(/\s/g, "")}`} className="text-ink underline-offset-4 hover:text-crimson hover:underline">
                    {advisor.phone}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <EnquiryDialog action={contactAdvisor} propertyName="your investments" advisorName={advisor.name} label="Contact advisor" />
            <RequestMeetingDialog
              advisorName={advisor.name}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#c9cfc9] bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
            />
          </div>
        </>
      ) : (
        <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
          No relationship manager is assigned to your account yet. You can still send an enquiry from any property, and the Knight Frank Capital Markets team will reply.
        </p>
      )}
    </section>
  );
}

const SHORTCUTS: Record<User["role"], { href: string; label: string; note: string }[]> = {
  investor: [
    { href: "/meetings", label: "My meetings", note: "Requests, proposals and confirmed times" },
    { href: "/enquiries", label: "My enquiries", note: "What you have asked Knight Frank" },
    { href: "/documents", label: "Documents", note: "Signed NDAs and Information Memoranda" },
  ],
  advisor: [
    { href: "/staff/investors", label: "Assigned investors", note: "Mandates and recorded activity" },
    { href: "/staff/meetings", label: "My meetings", note: "Requests to answer and upcoming meetings" },
    { href: "/staff/enquiries", label: "Enquiries", note: "Messages to follow up and NDAs to confirm" },
  ],
  admin: [
    { href: "/staff/access", label: "User access", note: "Who can sign in, and what each role can open" },
    { href: "/staff/audit", label: "Audit log", note: "Every recorded investor event" },
    { href: "/staff/properties", label: "Manage properties", note: "Status, off-market and added listings" },
  ],
};

function Shortcuts({ role }: { role: User["role"] }) {
  return (
    <nav aria-label="Your account pages" className={`${CARD} py-3 md:py-3`}>
      <ul className="divide-y divide-line">
        {SHORTCUTS[role].map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="group flex items-center justify-between gap-4 py-4">
              <span>
                <span className="block text-[15px] text-ink transition-colors group-hover:text-crimson">{s.label}</span>
                <span className="block text-[13px] text-muted-foreground">{s.note}</span>
              </span>
              <span aria-hidden className="text-crimson">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
