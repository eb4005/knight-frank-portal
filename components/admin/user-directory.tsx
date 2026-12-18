"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Row } from "@/components/admin/investor-directory";
import { SideDrawer } from "@/components/side-drawer";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Account = {
  id: string;
  name: string;
  title: string;
  organisation: string;
  email: string;
  role: Role;
  /** Investors: their advisor's name, or null when none is assigned. */
  advisor?: string | null;
  /** Advisors: the investors they look after. */
  clients?: string[];
};

const ROLES: { id: Role | "all"; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "investor", label: "Investors" },
  { id: "advisor", label: "Advisors" },
  { id: "admin", label: "Admins" },
];

/** What each role can open: the same rules the server checks on every page. */
const CAN: Record<Role, string[]> = {
  investor: ["Browse opportunities and use the assistant", "Open off-market deals and IMs after signing the NDA", "Save and compare deals, request meetings, send enquiries"],
  advisor: ["Every listing, including off-market deals", "Activity, enquiries and meetings of assigned investors", "Confirm NDAs or withdraw access"],
  admin: ["Every listing, including off-market deals", "Activity and enquiries of all investors, and the audit log", "Add properties and change their status", "See who has access"],
};

export function UserDirectory({ accounts }: { accounts: Account[] }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState<Account | null>(null);
  const q = query.trim().toLowerCase();
  const shown = accounts.filter((a) => (role === "all" || a.role === role) && [a.name, a.organisation, a.email, a.title].join(" ").toLowerCase().includes(q));

  return (
    <div data-user-directory>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="Role" className="inline-flex max-w-full overflow-x-auto rounded-[5px] bg-[#f1efe9] p-1">
          {ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === role}
              onClick={() => setRole(r.id)}
              className={cn("h-8 whitespace-nowrap rounded-[4px] px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-crimson", r.id === role ? "bg-ink text-white" : "text-ink hover:bg-white")}
            >
              {r.label}
            </button>
          ))}
        </div>
        <label className="relative max-sm:w-full">
          <span className="sr-only">Search by name, firm or email</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, firm or email"
            className="h-10 w-full rounded-[5px] border border-line bg-white pl-9 pr-3 text-[14px] text-ink outline-none transition-colors hover:border-ink/40 focus-visible:border-ink sm:w-[260px]"
          />
        </label>
      </div>
      <p role="status" className="sr-only">
        {shown.length} {shown.length === 1 ? "account" : "accounts"} shown
      </p>
      {shown.length ? (
        <ul className="mt-4 divide-y divide-line rounded-[6px] border border-line bg-white px-5 md:px-7">
          {shown.map((a) => (
            <li key={a.id} data-account={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <h2 className="text-[19px] leading-snug text-ink">{a.name}</h2>
                <p className="truncate text-[13px] text-muted-foreground">{a.email}</p>
              </div>
              <div className="min-w-0 text-[14px] max-lg:order-3 max-lg:col-span-2">
                <p className="text-ink">{ROLE_LABEL[a.role]}</p>
                <p className="text-[13px] text-muted-foreground">{a.organisation}</p>
              </div>
              <p className="text-[13px] text-muted-foreground max-lg:order-4 max-lg:col-span-2">
                {a.role === "investor" ? (a.advisor ? `Advisor: ${a.advisor}` : "No advisor assigned") : a.clients ? `${a.clients.length} assigned ${a.clients.length === 1 ? "investor" : "investors"}` : ""}
              </p>
              <button
                type="button"
                onClick={() => {
                  setPerson(a);
                  setOpen(true);
                }}
                aria-label={`View access for ${a.name}`}
                className="h-10 rounded-[5px] border border-line bg-white px-4 text-[14px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-crimson"
              >
                View
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-[6px] border border-line bg-white px-6 py-10 text-center text-[14px] text-muted-foreground">No account matches your search.</p>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        {person && (
          <SideDrawer data-account-drawer>
            <div className="border-b border-line bg-white px-6 py-5">
              <SheetTitle className="pr-8 text-[24px] font-normal">{person.name}</SheetTitle>
              <SheetDescription className="mt-0.5 text-[13px]">
                {person.title}, {person.organisation}
              </SheetDescription>
            </div>
            <div className="flex-1 space-y-7 px-6 py-6">
              <dl className="divide-y divide-line rounded-[6px] border border-line bg-white px-4 text-[14px]">
                <Row className="py-3" label="Email" value={person.email} />
                <Row className="py-3" label="Account type" value={ROLE_LABEL[person.role]} />
                {person.role === "investor" && <Row className="py-3" label="Advisor" value={person.advisor ?? "Not assigned"} />}
                {person.clients && <Row className="py-3" label="Assigned investors" value={person.clients.join(", ") || "None"} />}
              </dl>
              <section>
                <h3 className="text-[18px] text-ink">What this account can do</h3>
                <ul className="mt-2 space-y-2 text-[14px] text-ink">
                  {CAN[person.role].map((c) => (
                    <li key={c} className="border-l-2 border-[#103b2e]/30 pl-3">
                      {c}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            {person.role === "investor" && (
              <div className="sticky bottom-0 border-t border-line bg-white px-6 py-4">
                <Link href={`/staff/clients/${person.id}`} className="flex h-10 items-center justify-center rounded-[5px] bg-crimson text-[14px] font-medium text-white transition-colors hover:bg-crimson-dark">
                  Open investor profile
                </Link>
              </div>
            )}
          </SideDrawer>
        )}
      </Sheet>
    </div>
  );
}
