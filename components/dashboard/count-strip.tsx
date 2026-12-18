"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useShortlist } from "@/components/property/use-shortlist";

const never = () => () => {};

// Dividers: two columns on small screens, four from 1024px.
const CELL = [
  "pr-4 lg:pr-6",
  "border-l border-line pl-4 lg:px-6",
  "border-line pr-4 max-lg:border-t lg:border-l lg:px-6",
  "border-l border-line pl-4 max-lg:border-t lg:pl-6",
];

/**
 * A slim row of linked counts above the panorama. Favourites live in this
 * browser's storage, so that one shows "–" until the page has read it.
 */
export function CountStrip({
  userId,
  matches,
  matchesHref,
  ndas,
  meetings,
}: {
  userId: string;
  matches: number;
  matchesHref: string;
  ndas: number;
  meetings: number;
}) {
  const { ids } = useShortlist(userId);
  const ready = useSyncExternalStore(never, () => true, () => false);
  const items = [
    { label: "Mandate matches", value: matches, href: matchesHref },
    { label: "Saved investments", value: ready ? ids.length : "–", href: "/favourites" },
    { label: "Signed NDAs", value: ndas, href: "/documents?tab=ndas" },
    { label: "Upcoming meetings", value: meetings, href: "/meetings" },
  ];
  return (
    <ul data-count-strip aria-label="Your account at a glance" className="mb-6 grid grid-cols-2 border-y border-line lg:grid-cols-4">
      {items.map((it, i) => (
        <li key={it.label} className={CELL[i]}>
          <Link href={it.href} className="group flex items-center gap-3 py-3.5 focus-visible:outline-2 focus-visible:outline-crimson">
            <span className="font-heading text-[26px] leading-none text-[#103b2e]">{it.value}</span>
            <span className="text-[13px] leading-tight text-muted-foreground transition-colors group-hover:text-ink">{it.label}</span>
            <ArrowUpRight aria-hidden className="ml-auto size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-crimson" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
