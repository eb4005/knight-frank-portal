import "server-only";
import { randomBytes } from "node:crypto";
import { recordEnquiry } from "./activity";
import type { User } from "./types";
import { findUserById } from "./users";

export type EnquiryState =
  | { ok: true; reference: string; advisor: { name: string; title: string; phone?: string } }
  | { ok: false; error: string }
  | undefined;

const TOPICS = ["viewing", "pricing", "call", "documents"] as const;

/**
 * Check and save an enquiry for the investor's advisor. `propertyId` is "" for
 * a general one (My profile, "Contact advisor").
 */
export async function submitEnquiry(user: User, propertyId: string, form: FormData): Promise<EnquiryState> {
  const topics = form.getAll("topic").filter((t): t is (typeof TOPICS)[number] =>
    TOPICS.includes(t as (typeof TOPICS)[number]),
  );
  const message = String(form.get("message") ?? "").trim();
  if (!topics.length && !message) {
    return { ok: false, error: "Choose what you'd like to discuss, or write a message." };
  }
  if (message.length > 2000) return { ok: false, error: "Please keep the message under 2,000 characters." };

  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const reference = `ENQ-${randomBytes(3).toString("hex").toUpperCase()}`;

  // Saved for the advisor's enquiries list (lib/activity.ts). Production: also
  // email the advisor.
  await recordEnquiry(user.id, { ref: reference, propertyId, topics, message });
  return {
    ok: true,
    reference,
    advisor: advisor
      ? { name: advisor.name, title: advisor.title, phone: advisor.phone }
      : { name: "The Knight Frank Capital Markets team", title: "" },
  };
}
