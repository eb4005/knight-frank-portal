"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MandateSummary } from "@/components/mandate-summary";
import { SideDrawer } from "@/components/side-drawer";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { InvestorSummary } from "@/lib/admin/overview";
import { cn } from "@/lib/utils";

const LINK = "border-b border-crimson pb-0.5 text-[14px] text-ink transition-colors hover:text-crimson";

/** Every investor, searchable; a row opens a summary at the side. */
export function InvestorDirectory({ investors, initialQuery }: { investors: InvestorSummary[]; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState<InvestorSummary | null>(null);
  const q = query.trim().toLowerCase();
  const shown = investors.filter((i) => [i.name, i.organisation, i.mandateLine, i.email].join(" ").toLowerCase().includes(q));

  return (
    <section data-admin-investors aria-labelledby="admin-investors" className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="admin-investors" className="text-[26px] text-ink">
          Investors
        </h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 max-sm:w-full">
          <label className="relative max-sm:w-full">
            <span className="sr-only">Find an investor, firm or mandate</span>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find an investor or firm"
              className="h-10 w-full rounded-[5px] border border-line bg-white pl-9 pr-3 text-[14px] text-ink outline-none transition-colors hover:border-ink/40 focus-visible:border-ink sm:w-[240px]"
            />
          </label>
          <Link href="/staff/access" className={LINK}>
            User access →
          </Link>
        </div>
      </div>
      <p role="status" className="sr-only">
        {shown.length} {shown.length === 1 ? "investor" : "investors"} shown
      </p>
      {shown.length ? (
        <ul data-directory className="mt-4 divide-y divide-line rounded-[6px] border border-line bg-white px-5 md:px-7">
          {shown.map((i) => (
            <li key={i.id} className="grid items-center gap-x-6 gap-y-3 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_auto_auto]">
              <div className="min-w-0">
                <h3 className="text-[19px] leading-snug text-ink">{i.name}</h3>
                <p className="text-[13px] text-muted-foreground">{i.organisation}</p>
              </div>
              <div className="min-w-0 text-[14px]">
                <p className="text-ink">{i.mandateLine}</p>
                <p className="text-[13px] text-muted-foreground">{i.lastActive ? `Last recorded ${i.lastActive}` : "No activity recorded yet"}</p>
              </div>
              <dl className="flex gap-6">
                <Figure label="Views, 7 days" value={i.lastActive ? i.views : null} />
                <Figure label="Saved" value={i.lastActive ? i.saved : null} />
                <Figure label="Open enquiries" value={i.lastActive ? i.openEnquiries : null} />
              </dl>
              <div className="flex items-center gap-5 lg:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPerson(i);
                    setOpen(true);
                  }}
                  aria-label={`Summary of ${i.name}`}
                  className="h-10 rounded-[5px] border border-line bg-white px-4 text-[14px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-crimson"
                >
                  Summary
                </button>
                <Link href={`/staff/clients/${i.id}`} aria-label={`Profile of ${i.name}`} className={LINK}>
                  Profile →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-[6px] border border-line bg-white px-6 py-10 text-center text-[14px] text-muted-foreground">No investor matches &ldquo;{query.trim()}&rdquo;.</p>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        {person && <InvestorDrawer i={person} />}
      </Sheet>
    </section>
  );
}

/** null = nothing recorded for this person, shown as "–" rather than 0. */
function Figure({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="font-heading text-[20px] leading-tight text-[#103b2e]">{value ?? <span aria-label="No records">–</span>}</dd>
    </div>
  );
}

function InvestorDrawer({ i }: { i: InvestorSummary }) {
  return (
    <SideDrawer data-investor-drawer>
      <div className="border-b border-line bg-white px-6 py-5">
        <SheetTitle className="pr-8 text-[24px] font-normal">{i.name}</SheetTitle>
        <SheetDescription className="mt-0.5 text-[13px]">
          {i.title}, {i.organisation}
        </SheetDescription>
      </div>
      <div className="flex-1 space-y-7 px-6 py-6">
        <dl className="grid grid-cols-4 gap-3">
          <Figure label="Views, 7 days" value={i.lastActive ? i.views : null} />
          <Figure label="Saved" value={i.lastActive ? i.saved : null} />
          <Figure label="NDAs" value={i.lastActive ? i.ndas : null} />
          <Figure label="Open enquiries" value={i.lastActive ? i.openEnquiries : null} />
        </dl>
        <dl className="space-y-2 text-[14px]">
          <Row label="Email" value={i.email} />
          <Row label="Advisor" value={i.advisor ?? "Not assigned"} />
          <Row label="Next meeting" value={i.nextMeeting ?? "None confirmed"} />
        </dl>
        <section>
          <h3 className="text-[18px] text-ink">Mandate</h3>
          {i.mandate ? <MandateSummary m={i.mandate} className="mt-2 rounded-[6px] border border-line bg-white [&>div]:px-4" /> : <p className="mt-2 text-[14px] text-muted-foreground">No mandate recorded.</p>}
        </section>
        <section>
          <h3 className="text-[18px] text-ink">Latest recorded activity</h3>
          {i.recent.length ? (
            <ol className="mt-2 divide-y divide-line rounded-[6px] border border-line bg-white px-4">
              {i.recent.map((e) => (
                <li key={e.key} className="py-3 text-[14px]">
                  {e.href ? (
                    <Link href={e.href} className="text-ink hover:text-crimson">
                      {e.text}
                    </Link>
                  ) : (
                    <span className="text-ink">{e.text}</span>
                  )}
                  <span className="block text-[12.5px] text-muted-foreground">{e.at}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-[14px] text-muted-foreground">Nothing recorded on this browser yet.</p>
          )}
        </section>
      </div>
      <div className="sticky bottom-0 border-t border-line bg-white px-6 py-4">
        <Link
          href={`/staff/clients/${i.id}`}
          className="flex h-10 items-center justify-center rounded-[5px] bg-crimson text-[14px] font-medium text-white transition-colors hover:bg-crimson-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson"
        >
          Open full profile
        </Link>
      </div>
    </SideDrawer>
  );
}

export function Row({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap justify-between gap-x-6", className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-ink">{value}</dd>
    </div>
  );
}
