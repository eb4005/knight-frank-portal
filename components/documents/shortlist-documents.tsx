"use client";

import { Download, FileText } from "lucide-react";
import Link from "next/link";
import { useShortlist } from "@/components/property/use-shortlist";

export type DocItem = { name: string; place: string; sample: boolean };

/** IM downloads for the public deals on this investor's shortlist (read from browser storage). */
export function ShortlistDocuments({ userId, items }: { userId: string; items: Record<string, DocItem> }) {
  const ids = useShortlist(userId).ids.filter((id) => items[id]);

  if (!ids.length) {
    return (
      <p className="rounded-panel border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
        Save deals to your favourites and their IMs appear here.{" "}
        <Link href="/portal" className="text-crimson underline-offset-4 hover:underline">
          Browse opportunities
        </Link>
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {ids.map((id) => (
        <li key={id}>
          <a
            href={`/property/${id}/im`}
            download
            className="group flex items-center gap-3 rounded-panel border border-line p-4 transition-colors hover:border-ink/40 hover:bg-warm-2"
          >
            <FileText className="size-5 shrink-0 text-crimson" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{items[id].name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {items[id].place} · Information Memorandum{items[id].sample ? " · sample" : ""}
              </span>
            </span>
            <Download className="size-4 text-muted-foreground group-hover:text-ink" />
          </a>
        </li>
      ))}
    </ul>
  );
}
