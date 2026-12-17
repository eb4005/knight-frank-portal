import Image from "next/image";
import Link from "next/link";
import { longDateTime } from "@/lib/format";
import { type Meeting, meetingGroup, outcomeLabel } from "@/lib/meetings";
import { ADVISOR_TZ, bothZones } from "@/lib/time";
import type { Property, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AdvisorRequestActions, CancelMeetingButton, InvestorProposalActions } from "./meeting-forms";

// One meeting request, as either party sees it: the slot in both time zones,
// what was originally asked, the latest proposal, its status and the history
// of who did what. `property` is passed only when the viewer may see the deal.

const ACTION_TEXT: Record<Meeting["log"][number]["action"], string> = {
  requested: "requested",
  accepted: "accepted",
  declined: "declined",
  proposed: "proposed",
  cancelled: "cancelled",
};

export function statusTone(m: Meeting) {
  const g = meetingGroup(m);
  return g === "pending" || g === "awaiting-investor" ? "bg-[#fbf1e6] text-[#8a5a1c]" : g === "upcoming" ? "bg-[#e8f0ea] text-[#103b2e]" : "bg-warm text-muted-foreground";
}

export function MeetingCard({
  m,
  viewer,
  people,
  property,
  showInvestor = true,
}: {
  m: Meeting;
  viewer: User;
  people: Map<string, User>;
  property?: Property;
  showInvestor?: boolean;
}) {
  const investor = people.get(m.investorId);
  const advisor = people.get(m.advisorId);
  const g = meetingGroup(m);
  const otherTz = viewer.role === "investor" ? ADVISOR_TZ : ADVISOR_TZ;
  const first = (u?: User) => u?.name.split(" ")[0] ?? "Knight Frank";
  const who = (id: string) => (id === viewer.id ? "You" : (people.get(id)?.name ?? "Knight Frank"));
  const proposed = m.requestedStart && m.start !== m.requestedStart;
  const note = g === "awaiting-investor" ? [...m.log].reverse().find((l) => l.action === "proposed")?.message : undefined;

  return (
    <article data-meeting={m.id} data-status={m.status} className="overflow-hidden rounded-[8px] border border-line bg-white">
      <div className="flex gap-4 p-4 sm:p-5">
        {property && (
          <Link href={`/property/${property.id}`} className="relative hidden size-20 shrink-0 overflow-hidden rounded-[6px] bg-warm sm:block">
            <Image src={property.images[0]} alt={property.name} fill sizes="80px" className="object-cover" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {m.topic === "viewing" ? "Viewing" : "Call"} · {m.durationMin} min{property ? ` · ${property.name}` : ""}
            </p>
            <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", statusTone(m))}>
              {g === "pending" && viewer.role === "advisor" ? `Awaiting ${first(advisor)}` : g === "awaiting-investor" && viewer.role === "investor" ? "Awaiting you" : outcomeLabel(m)}
            </span>
          </div>
          {showInvestor && investor && (
            <p className="mt-1 font-heading text-[19px] leading-tight text-ink">
              {viewer.role === "investor" ? `With ${advisor?.name ?? "your advisor"}` : investor.name}
              {viewer.role !== "investor" && <span className="ml-2 font-sans text-[12.5px] text-muted-foreground">{investor.organisation}</span>}
            </p>
          )}
          <p className="mt-1.5 text-[14px] font-medium tabular-nums text-ink">{bothZones(m.start, m.tz, otherTz)}</p>
          {proposed && (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Originally requested: {bothZones(m.requestedStart!, m.tz, otherTz)}
            </p>
          )}
          {note && <p className="mt-1.5 text-[13px] text-ink">&ldquo;{note}&rdquo;</p>}
          <p className="mt-0.5 text-[12px] text-muted-foreground">Ref {m.id}{m.enquiryRef ? ` · answers ${m.enquiryRef}` : ""}</p>

          <div className="mt-3">
            {g === "pending" && viewer.role === "advisor" && viewer.id === m.advisorId && (
              <AdvisorRequestActions investorId={m.investorId} id={m.id} version={m.version} firstName={first(investor)} />
            )}
            {g === "awaiting-investor" && viewer.id === m.investorId && <InvestorProposalActions id={m.id} version={m.version} />}
            {g === "upcoming" && (viewer.id === m.investorId || viewer.id === m.advisorId) && (
              <CancelMeetingButton investorId={m.investorId} id={m.id} version={m.version} />
            )}
          </div>
        </div>
      </div>
      <details className="border-t border-line bg-[#faf9f6] px-4 py-2.5 text-[12.5px] sm:px-5">
        <summary className="cursor-pointer text-muted-foreground">History ({m.log.length})</summary>
        <ol className="mt-2 space-y-1.5">
          {m.log.map((l, i) => (
            <li key={i} className="text-ink">
              <span className="text-muted-foreground">{longDateTime(l.at)}</span> · {who(l.actorId)} {ACTION_TEXT[l.action]}
              {l.start && (l.action === "requested" || l.action === "proposed") ? ` ${bothZones(l.start, m.tz, otherTz)}` : ""}
              {l.message && <span className="block pl-3 text-muted-foreground">&ldquo;{l.message}&rdquo;</span>}
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}
