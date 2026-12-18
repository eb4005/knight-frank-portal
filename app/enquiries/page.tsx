import type { Metadata } from "next";
import Link from "next/link";
import { contactAdvisor } from "@/app/actions/enquiries";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { EnquiryDialog } from "@/components/property/enquiry-dialog";
import { getEnquiries, TOPIC_LABEL } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { longDateTime } from "@/lib/format";
import { getMeetings } from "@/lib/meetings";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";
import { getStaffReview } from "@/lib/staff-review";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "My enquiries | Knight Frank" };

// What this investor has asked Knight Frank, and whether it was followed up.
export default async function EnquiriesPage() {
  const user = await requireUser(["investor"]);
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const [all, review, meetings, live, ndas] = await Promise.all([getEnquiries(user.id), getStaffReview(), getMeetings(user.id), getProperties(), getNdas(user)]);
  // Only what they really sent: the built-in sample history is for the staff view.
  const enquiries = all.filter((e) => !e.sample);

  /** The deal's name, only if this investor may see it. */
  const about = (id: string) => {
    if (!id) return { title: "General enquiry" };
    const p = live.find((x) => x.id === id);
    if (!p) return { title: "A listing that is no longer available" };
    return { title: canSeeDetails(user, p, ndas) ? p.name : "Off-market opportunity", href: `/property/${p.id}` };
  };

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: "/", label: "Overview" }, { label: "My enquiries" }]} />
      <main data-investor-enquiries className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto w-full max-w-[1100px] px-5 py-12 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              {advisor && <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">With {advisor.name}</p>}
              <h1 className="mt-2 text-[34px] leading-tight text-ink md:text-[40px]">My enquiries</h1>
            </div>
            <div>
              <EnquiryDialog action={contactAdvisor} propertyName="your investments" advisorName={advisor?.name} label="New enquiry" />
            </div>
          </div>

          {enquiries.length ? (
            <ul className="mt-8 divide-y divide-line rounded-[6px] border border-line bg-white px-5 md:px-7">
              {enquiries.map((e) => {
                const deal = about(e.propertyId);
                const handledAt = review.handled[e.ref];
                const meeting = meetings.find((m) => m.enquiryRef === e.ref);
                return (
                  <li key={e.ref} data-enquiry={e.ref} className="grid gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,1fr)_240px]">
                    <div className="min-w-0">
                      <h2 className="text-[19px] leading-snug text-ink">
                        {deal.href ? (
                          <Link href={deal.href} className="transition-colors hover:text-crimson">
                            {deal.title}
                          </Link>
                        ) : (
                          deal.title
                        )}
                      </h2>
                      {e.topics.length > 0 && <p className="mt-1 text-[13px] text-muted-foreground">{e.topics.map((t) => TOPIC_LABEL[t] ?? t).join(" · ")}</p>}
                      {e.message && <p className="mt-2 break-words text-[14px] leading-relaxed text-ink">&ldquo;{e.message}&rdquo;</p>}
                    </div>
                    <div className="text-[13px] text-muted-foreground md:text-right">
                      <p className={handledAt ? "text-[#103b2e]" : "text-ink"}>{handledAt ? "Followed up" : "Awaiting Knight Frank"}</p>
                      <p className="mt-1">
                        {handledAt ? longDateTime(handledAt) : `Sent ${longDateTime(e.at)}`}
                      </p>
                      <p className="mt-1">{e.ref}</p>
                      {meeting && (
                        <Link href="/meetings" className="mt-2 inline-block border-b border-crimson pb-0.5 text-ink hover:text-crimson">
                          See the meeting →
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-8 rounded-[6px] border border-line bg-white px-6 py-10 text-center text-[14px] text-muted-foreground">
              No enquiries yet. Use Speak to Knight Frank on any property, or send a general enquiry here.
            </p>
          )}
          {enquiries.length > 0 && <p className="mt-3 text-[12.5px] text-muted-foreground">Your most recent enquiries. Long messages are shortened here.</p>}
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
