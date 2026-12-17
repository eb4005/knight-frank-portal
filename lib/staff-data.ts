import "server-only";
import { type ActivityEvent, type Enquiry, getActivity, getEnquiries, savedFrom } from "./activity";
import { getNdasFor } from "./nda";
import { getAllProperties } from "./properties";
import { getStaffReview, ndaKey, type StaffReview } from "./staff-review";
import type { Property, User } from "./types";
import { listClientsOf } from "./users";

// Everything the staff pages show about clients, gathered in one place.

export type ClientNda = { propertyId: string; signedAt: string; confirmedAt?: string };

export type ClientFile = {
  client: User;
  events: ActivityEvent[];
  enquiries: (Enquiry & { handledAt?: string })[];
  ndas: ClientNda[];
  saved: string[];
  lastActive?: string;
  viewsThisWeek: number;
};

/** The clients a staff member looks after. Advisors: their own; admins: everyone (all are with a1 in the demo). */
export function clientsFor(staff: User): User[] {
  return listClientsOf(staff.role === "admin" ? "a1" : staff.id);
}

export async function clientFile(client: User, review: StaffReview): Promise<ClientFile> {
  const [events, enquiries, ndaRecord] = await Promise.all([
    getActivity(client.id),
    getEnquiries(client.id),
    getNdasFor(client.id),
  ]);
  const weekAgo = Date.now() - 7 * 86_400_000;
  return {
    client,
    events,
    enquiries: enquiries.map((e) => ({ ...e, handledAt: review.handled[e.ref] })),
    ndas: Object.entries(ndaRecord)
      .map(([propertyId, signedAt]) => ({
        propertyId,
        signedAt,
        confirmedAt: review.ndaConfirmed[ndaKey(client.id, propertyId)],
      }))
      .sort((a, b) => b.signedAt.localeCompare(a.signedAt)),
    saved: savedFrom(events),
    lastActive: events[0]?.at,
    viewsThisWeek: events.filter((e) => e.type === "view" && Date.parse(e.at) >= weekAgo).length,
  };
}

export async function clientFiles(staff: User) {
  const review = await getStaffReview();
  const files = await Promise.all(clientsFor(staff).map((c) => clientFile(c, review)));
  // Most recently active first.
  return files.sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? ""));
}

/** id → property (archived included), so feeds can name every deal. */
export async function propertyIndex(): Promise<Map<string, Property>> {
  return new Map((await getAllProperties()).map((p) => [p.id, p]));
}

export type FeedItem = ActivityEvent & { client: User; count: number };

/**
 * One feed for several clients, newest first. Repeat views of the same deal by
 * the same client on the same day are folded into one line ("viewed 3 times").
 */
export function buildFeed(files: ClientFile[], limit = 20): FeedItem[] {
  const items: FeedItem[] = [];
  for (const f of files) {
    for (const e of f.events) {
      const prev = items.find(
        (i) =>
          i.client.id === f.client.id &&
          i.type === "view" &&
          e.type === "view" &&
          i.propertyId === e.propertyId &&
          i.at.slice(0, 10) === e.at.slice(0, 10),
      );
      if (prev) prev.count++;
      else items.push({ ...e, client: f.client, count: 1 });
    }
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
