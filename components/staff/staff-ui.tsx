import { Download, Eye, FileSignature, Heart, HeartOff, Mail } from "lucide-react";
import Link from "next/link";
import { confirmNda, setEnquiryHandled, withdrawNda } from "@/app/staff/actions";
import { type ActivityType, TOPIC_LABEL } from "@/lib/activity";
import { shortDate, timeAgo } from "@/lib/format";
import type { ClientFile, FeedItem } from "@/lib/staff-data";
import type { Property, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PendingButton } from "./pending-button";

// Building blocks for the staff pages (server components; the buttons are
// plain forms that call server actions).

const ACTION: Record<ActivityType, { icon: typeof Eye; text: string }> = {
  view: { icon: Eye, text: "viewed" },
  save: { icon: Heart, text: "added to favourites" },
  unsave: { icon: HeartOff, text: "removed from favourites" },
  nda: { icon: FileSignature, text: "signed the NDA for" },
  im: { icon: Download, text: "downloaded the IM for" },
  enquiry: { icon: Mail, text: "sent an enquiry about" },
};

export function SampleTag() {
  return (
    <span className="ml-1.5 rounded bg-warm px-1.5 py-0.5 align-middle text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
      Sample
    </span>
  );
}

export function Stat({ label, value, note, alert }: { label: string; value: number | string; note?: string; alert?: boolean }) {
  return (
    <div className="rounded-panel border border-line bg-white p-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("mt-2 font-heading text-4xl tabular-nums", alert ? "text-crimson" : "text-ink")}>{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

export function PropertyLink({ p }: { p?: Property }) {
  if (!p) return <span className="text-muted-foreground">a listing that has been removed</span>;
  return (
    <Link href={`/property/${p.id}`} className="font-medium text-ink underline-offset-4 hover:text-crimson hover:underline">
      {p.name}
      {p.confidential && <span className="sr-only"> (confidential)</span>}
    </Link>
  );
}

/** "Sarah Al Mansoori viewed Rhine Gateway Logistics Park 3 times · 2 hours ago" */
export function ActivityFeed({
  items,
  properties,
  showClient = true,
  empty = "No activity yet.",
}: {
  items: FeedItem[];
  properties: Map<string, Property>;
  showClient?: boolean;
  empty?: string;
}) {
  if (!items.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ol className="divide-y divide-line rounded-panel border border-line bg-white" data-feed>
      {items.map((item, i) => {
        const { icon: Icon, text } = ACTION[item.type];
        return (
          <li key={`${item.client.id}-${item.at}-${i}`} className="flex gap-3 px-5 py-3.5 text-sm">
            <Icon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                item.type === "enquiry" || item.type === "nda" ? "text-crimson" : "text-muted-foreground",
              )}
              aria-hidden
            />
            <p className="min-w-0 flex-1 leading-relaxed text-muted-foreground">
              {showClient && (
                <Link href={`/staff/clients/${item.client.id}`} className="font-medium text-ink hover:text-crimson">
                  {item.client.name}
                </Link>
              )}{" "}
              {item.propertyId ? (
                <>
                  {showClient ? text : text.charAt(0).toUpperCase() + text.slice(1)}{" "}
                  <PropertyLink p={properties.get(item.propertyId)} />
                </>
              ) : (
                // A general request (no single deal), e.g. a call requested through the assistant.
                <>{showClient ? "sent a general enquiry" : "Sent a general enquiry"}</>
              )}
              {item.count > 1 && ` ${item.count} times`}
              {item.sample && <SampleTag />}
            </p>
            <time dateTime={item.at} className="shrink-0 text-xs text-muted-foreground" title={shortDate(item.at)}>
              {timeAgo(item.at)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}

type EnquiryRow = ClientFile["enquiries"][number] & { client: User };

export function EnquiryList({
  enquiries,
  properties,
  showClient = true,
  empty = "No enquiries.",
  extra,
}: {
  enquiries: EnquiryRow[];
  properties: Map<string, Property>;
  showClient?: boolean;
  empty?: string;
  /** Extra controls under an enquiry (e.g. "Propose a time" for a callback). */
  extra?: (e: EnquiryRow) => React.ReactNode;
}) {
  if (!enquiries.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="space-y-3" data-enquiries>
      {enquiries.map((e) => (
        <li
          key={e.ref}
          id={e.ref}
          className={cn("scroll-mt-24 rounded-panel border bg-white p-5", e.handledAt ? "border-line" : "border-crimson/40")}
          data-ref={e.ref}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">
                {showClient && (
                  <>
                    <Link href={`/staff/clients/${e.client.id}`} className="font-medium text-ink hover:text-crimson">
                      {e.client.name}
                    </Link>{" "}
                    ·{" "}
                  </>
                )}
                {e.propertyId ? (
                  <PropertyLink p={properties.get(e.propertyId)} />
                ) : (
                  <span className="font-medium text-ink">General enquiry</span>
                )}
                {e.sample && <SampleTag />}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {e.ref} · {timeAgo(e.at)}
                {e.handledAt ? ` · handled ${timeAgo(e.handledAt)}` : ""}
              </p>
            </div>
            <form action={setEnquiryHandled.bind(null, e.client.id, e.ref, !e.handledAt)}>
              <PendingButton variant={e.handledAt ? "ghost" : "default"}>
                {e.handledAt ? "Reopen" : "Mark as handled"}
              </PendingButton>
            </form>
          </div>
          {(e.topics.length > 0 || e.when || e.via) && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {e.topics.map((t) => (
                <li key={t} className="rounded-full bg-warm-2 px-2.5 py-1 text-xs text-ink">
                  {TOPIC_LABEL[t] ?? t}
                </li>
              ))}
              {e.when && (
                <li className="rounded-full bg-ink px-2.5 py-1 text-xs text-white">Preferred time: {e.when}</li>
              )}
              {e.via && (
                <li className="rounded-full border border-line px-2.5 py-1 text-xs text-muted-foreground">
                  Sent from the AI assistant
                </li>
              )}
            </ul>
          )}
          {e.message && <p className="mt-3 text-sm leading-relaxed text-ink">&ldquo;{e.message}&rdquo;</p>}
          {extra && <div className="mt-3">{extra(e)}</div>}
        </li>
      ))}
    </ul>
  );
}

type NdaRow = ClientFile["ndas"][number] & { client: User };

export function NdaRegister({
  ndas,
  properties,
  showClient = true,
}: {
  ndas: NdaRow[];
  properties: Map<string, Property>;
  showClient?: boolean;
}) {
  if (!ndas.length) {
    return (
      <EmptyNote>
        No NDAs signed yet. When a client signs one for a confidential deal it appears here for review.
      </EmptyNote>
    );
  }
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white" data-ndas>
      {ndas.map((n) => (
        <li key={`${n.client.id}-${n.propertyId}`} className="flex gap-3 px-5 py-4 text-sm">
          <FileSignature className="mt-0.5 size-4 shrink-0 text-crimson" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground">
              {showClient && <span className="font-medium text-ink">{n.client.name} · </span>}
              <PropertyLink p={properties.get(n.propertyId)} />
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Signed {timeAgo(n.signedAt)} · approved automatically (demo)
              {n.confirmedAt ? ` · confirmed ${timeAgo(n.confirmedAt)}` : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!n.confirmedAt && (
                <form action={confirmNda.bind(null, n.client.id, n.propertyId)}>
                  <PendingButton variant="default">Confirm</PendingButton>
                </form>
              )}
              <form action={withdrawNda.bind(null, n.client.id, n.propertyId)}>
                <PendingButton variant="ghost" title="The deal locks again for this client">
                  Withdraw access
                </PendingButton>
              </form>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-panel border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="text-2xl text-ink">{children}</h2>
      {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
    </div>
  );
}
