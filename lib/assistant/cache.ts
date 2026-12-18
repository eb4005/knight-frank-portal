import { createHash } from "node:crypto";
import type { Listing } from "@/lib/filters";

// Two small in-memory caches (per server), so repeating a question costs no AI
// request: finished answers, and how Claude read a complete search. Nothing is
// shared between users: the user id is part of every key.

const TTL_MS = 10 * 60_000;
const MAX = 500;
/** ASSISTANT_CACHE=off turns both off (used while diagnosing). */
const ON = process.env.ASSISTANT_CACHE !== "off";

function store<T>() {
  const map = new Map<string, { at: number; value: T }>();
  return {
    get(key: string): T | undefined {
      const hit = ON ? map.get(key) : undefined;
      return hit && Date.now() - hit.at < TTL_MS ? hit.value : undefined;
    },
    set(key: string, value: T) {
      if (!ON) return;
      map.set(key, { at: Date.now(), value });
      if (map.size > MAX) map.delete(map.keys().next().value!);
    },
    clear: () => map.clear(),
  };
}

export const answers = store<string>();
export const readings = store<string>();

/**
 * Changes whenever anything this user may see changes: a price edited by an
 * admin, a deal added, an NDA signed or withdrawn, a changed mandate fit.
 */
export const fingerprint = (listings: Listing[]) => createHash("sha256").update(JSON.stringify(listings)).digest("base64url").slice(0, 22);
