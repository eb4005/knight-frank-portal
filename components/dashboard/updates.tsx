import { ArrowRight, CalendarClock, FileSignature, FileText, MessageSquare } from "lucide-react";
import Link from "next/link";
import { timeAgo } from "@/lib/format";
import type { Update } from "@/lib/updates";

const ICON = { meeting: CalendarClock, enquiry: MessageSquare, nda: FileSignature, document: FileText };

/** Up to three recent events, each linked to where it can be dealt with. */
export function UpdatesList({ updates }: { updates: Update[] }) {
  return (
    <ul data-updates className="divide-y divide-line rounded-[6px] border border-line bg-white">
      {updates.map((u) => {
        const Icon = ICON[u.kind];
        return (
          <li key={u.key}>
            <Link href={u.href} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[#faf9f6] focus-visible:outline-2 focus-visible:outline-crimson">
              <Icon aria-hidden className="size-4 shrink-0 text-crimson" />
              <span className="min-w-0 flex-1 text-[14px] text-ink">{u.text}</span>
              <time dateTime={u.at} className="shrink-0 text-[12.5px] text-muted-foreground">
                {timeAgo(u.at)}
              </time>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-crimson max-sm:hidden" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
