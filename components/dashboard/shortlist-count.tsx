"use client";

import { useShortlist } from "@/components/property/use-shortlist";

/** The shortlist size, read from this browser's storage (so it renders client-side). */
export function ShortlistCount({ userId }: { userId: string }) {
  return <>{useShortlist(userId).ids.length}</>;
}
