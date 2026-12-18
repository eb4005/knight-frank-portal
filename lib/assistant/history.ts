import { listingId, type Listing } from "@/lib/filters";
import type { Property } from "@/lib/types";
import type { ChatTurn } from "./types";

const REMOVED = "(An earlier answer about an off-market deal.)";

/**
 * The chat history is kept in the browser, so it can be older than the
 * investor's access: an answer given while an NDA was in place must not be
 * passed on after it ends. Earlier answers naming a deal that is locked now are
 * taken out before anything reads them. (The investor's own words stay.)
 */
export function withoutLocked(history: ChatTurn[], listings: Listing[], all: Property[]): ChatTurn[] {
  const locked = new Set(listings.flatMap((l) => (l.locked ? [listingId(l)] : [])));
  const names = all.filter((p) => locked.has(p.id)).map((p) => p.name.toLowerCase());
  return history.map((t) => (t.role === "assistant" && names.some((n) => t.text.toLowerCase().includes(n)) ? { ...t, text: REMOVED } : t));
}
