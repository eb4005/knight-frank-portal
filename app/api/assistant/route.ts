import { NextResponse } from "next/server";
import { withoutLocked } from "@/lib/assistant/history";
import { runAssistant } from "@/lib/assistant/run";
import type { AssistantRequest, ChatTurn } from "@/lib/assistant/types";
import { getCurrentUser } from "@/lib/auth";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getNdas } from "@/lib/nda";
import { getProperties } from "@/lib/properties";

// POST /api/assistant: { message, current, history } → { reply, href, count, source }.
// Runs on the server so the AI key stays secret and the listings are filtered
// for this user (confidential deals stay locked) before any AI sees them.

const PER_MINUTE = 12;
const recent = new Map<string, number[]>();

/** A simple per-user limit, to protect the free AI quota. (Per server instance; production would use a shared store.) */
function tooMany(userId: string) {
  const now = Date.now();
  const times = (recent.get(userId) ?? []).filter((t) => now - t < 60_000);
  times.push(now);
  recent.set(userId, times);
  return times.length > PER_MINUTE;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (tooMany(user.id)) {
    return NextResponse.json({ error: "That's a lot of questions at once. Please wait a moment." }, { status: 429 });
  }

  let body: Partial<AssistantRequest>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
  if (!message) return NextResponse.json({ error: "Type a question first." }, { status: 400 });
  const history: ChatTurn[] = (Array.isArray(body.history) ? body.history : [])
    .filter((t): t is ChatTurn => !!t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-6)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
  const current = typeof body.current === "string" ? body.current.replace(/^\?/, "").slice(0, 500) : "";

  // Ids only; anything that isn't a listing this user can see is ignored later.
  const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v);
  const saved = Array.isArray(body.saved) ? [...new Set(body.saved.filter(isId))].slice(0, 30) : [];
  const viewing = isId(body.viewing) ? body.viewing : undefined;
  const lastAction = body.lastAction === "compare" ? "compare" : body.lastAction === "search" ? "search" : undefined;
  // Checked field by field against this user's listings in sanitizeState; oversized state is ignored.
  const state = body.state && JSON.stringify(body.state).length <= 8_000 ? body.state : undefined;

  const properties = await getProperties();
  const listings = toListings(properties, user, await getNdas(user));
  const result = await runAssistant({ message, current, history: withoutLocked(history, listings, properties), saved, viewing, lastAction, state }, user, listings, filterDefaultsFor(user));
  return NextResponse.json(result);
}
