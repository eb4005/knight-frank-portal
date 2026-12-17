import "server-only";
import { readSigned, writeSigned } from "./signed-cookie";

// What Knight Frank staff have done with client items: enquiries marked as
// handled, and NDAs confirmed after review. NDAs are approved automatically
// in the demo (the brief allows this); the advisor's confirmation is the
// review step a compliance team would want on record.
// Prototype: a signed cookie shared by the staff accounts on this browser.
// Production: columns on the enquiry and NDA tables, with who did it.

export type StaffReview = {
  /** enquiry reference → ISO date handled */
  handled: Record<string, string>;
  /** "userId:propertyId" → ISO date confirmed */
  ndaConfirmed: Record<string, string>;
};

const COOKIE = "kf_staff_review";
const SUBJECT = "staff";

export const ndaKey = (userId: string, propertyId: string) => `${userId}:${propertyId}`;

export async function getStaffReview(): Promise<StaffReview> {
  const saved = await readSigned<StaffReview>(COOKIE, SUBJECT);
  return { handled: saved?.handled ?? {}, ndaConfirmed: saved?.ndaConfirmed ?? {} };
}

export async function updateStaffReview(change: (r: StaffReview) => void) {
  const review = await getStaffReview();
  change(review);
  await writeSigned(COOKIE, SUBJECT, review, { days: 90 });
}
