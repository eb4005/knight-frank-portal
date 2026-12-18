import "server-only";
import { getNdas } from "./nda";
import { getNotifications, type Notification } from "./notifications";
import { getProperties } from "./properties";
import { getStaffReview, ndaKey } from "./staff-review";
import type { User } from "./types";

// "Updates for you" on the investor's Overview: what Knight Frank did for this
// investor lately. Like the notifications, each one comes from a record the
// portal holds (meeting replies, followed-up enquiries, NDAs and the IMs they
// released); nothing is made up and nothing extra is stored.

export type Update = Notification & { kind: "meeting" | "enquiry" | "nda" | "document" };

const RECENT_DAYS = 30;

export async function getUpdates(user: User, advisorName: string | undefined, limit = 3): Promise<Update[]> {
  const [notes, ndas, live, review] = await Promise.all([getNotifications(user, advisorName), getNdas(user), getProperties(), getStaffReview()]);
  const out: Update[] = notes.items.map(({ key, at, text, href }) => ({ key, at, text, href, kind: href === "/meetings" ? "meeting" : "enquiry" }));
  for (const p of live) {
    // Only deals this investor has signed for, so a locked deal is never named.
    if (!p.confidential || !Object.hasOwn(ndas, p.id)) continue;
    const signedAt = ndas[p.id];
    const confirmedAt = review.ndaConfirmed[ndaKey(user.id, p.id)];
    out.push(
      // A confirmation older than the signature belongs to an earlier, withdrawn NDA.
      confirmedAt && confirmedAt >= signedAt
        ? { key: `c-${p.id}`, kind: "nda", at: confirmedAt, text: `Knight Frank confirmed your NDA · ${p.name}`, href: "/documents?tab=ndas" }
        : { key: `d-${p.id}`, kind: "document", at: signedAt, text: `Information Memorandum available · ${p.name}`, href: "/documents?tab=ims" },
    );
  }
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
  return out
    .filter((u) => u.at >= since)
    .sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key))
    .slice(0, limit);
}
