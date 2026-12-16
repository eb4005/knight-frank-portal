"use client";

import Image from "next/image";
import Link from "next/link";
import { useRecent } from "@/components/property/use-recent";

export type RecentItem = { title: string; subtitle: string; image: string };

/** "Pick up where you left off": the last properties this investor opened. */
export function RecentlyViewed({ userId, items }: { userId: string; items: Record<string, RecentItem> }) {
  const ids = useRecent(userId).filter((id) => items[id]).slice(0, 4);

  if (!ids.length) {
    return (
      <p className="rounded-panel border border-dashed border-border bg-white px-5 py-6 text-sm text-muted-foreground">
        Properties you open will appear here, so you can pick up where you left off.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ids.map((id) => {
        const it = items[id];
        return (
          <li key={id}>
            <Link
              href={`/property/${id}`}
              className="flex items-center gap-3 rounded-panel border border-line bg-white p-2.5 pr-4 text-[13px] transition-colors hover:border-ink"
            >
              <span className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg bg-warm">
                <Image src={it.image} alt="" fill sizes="56px" className="object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{it.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{it.subtitle}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
