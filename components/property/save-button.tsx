"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useShortlist } from "./use-shortlist";

export function SaveButton({ userId, propertyId }: { userId: string; propertyId: string }) {
  const { has, toggle } = useShortlist(userId);
  const saved = has(propertyId);
  return (
    <Button
      variant="outline"
      aria-pressed={saved}
      onClick={() => toggle(propertyId)}
      className={saved ? "border-brand-navy/40 text-brand-navy" : undefined}
    >
      {saved ? <BookmarkCheck className="size-4 text-brand-red" /> : <Bookmark className="size-4" />}
      {saved ? "Saved" : "Save"}
    </Button>
  );
}
