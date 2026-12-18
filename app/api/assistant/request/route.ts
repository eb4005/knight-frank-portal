import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getEnquiries, recordEnquiry } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { getProperty } from "@/lib/properties";
import { findUserById } from "@/lib/users";

// POST /api/assistant/request: { topic: "call" | "viewing", when, propertyId? } → { ref, advisor }.
// Sends a call or viewing request to the investor's advisor. The assistant only
// proposes it; this runs when the investor presses "Send request" in the chat,
// so nothing is sent without their confirmation. It lands in the advisor's
// enquiries inbox like the "Speak to Knight Frank" form. Pressing twice, or a
// retry after a lost connection, gives back the request already sent.

const REPEAT_MS = 10 * 60_000;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (user.role !== "investor") {
    return NextResponse.json({ error: "Call requests are part of the investor view." }, { status: 403 });
  }

  let body: { topic?: unknown; when?: unknown; propertyId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const topic = body.topic === "viewing" ? "viewing" : body.topic === "call" ? "call" : null;
  if (!topic) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const when = typeof body.when === "string" ? body.when.replace(/\s+/g, " ").trim().slice(0, 60) : "";

  // Optional: the deal it is about. Must be a live listing (archived ones are gone for investors).
  let propertyId = "";
  if (typeof body.propertyId === "string" && body.propertyId) {
    const p = await getProperty(body.propertyId);
    if (!p || p.status === "archived") {
      return NextResponse.json({ error: "That opportunity is no longer available." }, { status: 404 });
    }
    propertyId = p.id;
  }
  if (topic === "viewing" && !propertyId) {
    return NextResponse.json({ error: "Choose the property you'd like to view." }, { status: 400 });
  }

  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const to = advisor ? { name: advisor.name, phone: advisor.phone } : { name: "The Knight Frank Capital Markets team" };
  const same = (await getEnquiries(user.id)).find(
    (e) => !e.sample && e.via === "assistant" && e.propertyId === propertyId && e.topics[0] === topic && (e.when ?? "") === when && Date.now() - Date.parse(e.at) < REPEAT_MS,
  );
  if (same) return NextResponse.json({ ref: same.ref, advisor: to });
  const ref = `ENQ-${randomBytes(3).toString("hex").toUpperCase()}`;
  await recordEnquiry(user.id, {
    ref,
    propertyId,
    topics: [topic],
    message: when ? "" : "No time given yet: please suggest one.",
    when: when || undefined,
    via: "assistant",
  });

  return NextResponse.json({ ref, advisor: to });
}
