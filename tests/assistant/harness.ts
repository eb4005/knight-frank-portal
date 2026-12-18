import { expect } from "vitest";
import { clearAssistantCache, runAssistant } from "@/lib/assistant/run";
import type { AssistantRequest, AssistantResponse, ChatTurn } from "@/lib/assistant/types";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getProperties } from "@/lib/properties";
import type { Mandate, User } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { llm, type Script } from "./llm-mock";

// Drives a conversation the way the chat window does: each message carries the
// previous answer's filters, action and conversation state. Nothing is sent or
// saved: an answer that asks the window to send a request is only recorded.

export type Who = "sarah" | "james" | "wei" | "advisor";
const IDS: Record<Who, string> = { sarah: "u1", james: "u2", wei: "u3", advisor: "a1" };

export type Expect = {
  /** portal = shows results; compare = opens the compare view; stay = no navigation. */
  route?: "portal" | "compare" | "stay";
  /** Filters in the answer's search (null = must be absent). */
  params?: Record<string, string | null>;
  /** Exact compare ids, in order. */
  ids?: string[];
  /** Number of deals in the compare view. */
  compareCount?: number;
  reply?: RegExp[];
  notReply?: RegExp[];
  /** A call/viewing request offered to the investor (null = none offered). */
  proposal?: { topic?: "call" | "viewing"; propertyId?: string | null; when?: RegExp } | null;
  /** The answer asks the window to send the pending request now (the investor said yes). */
  send?: boolean;
  /** For P3: the request the window sends is a meeting in the meetings feature. */
  sendsMeeting?: boolean;
  /** The reply must not reveal any confidential deal's details. */
  noLeak?: boolean;
  /** Text the AI's reply call was shown (mocked AI only). */
  aiSaw?: RegExp[];
  /** Number of results the search found (the authoritative count). */
  count?: number;
  /** The reply states the same count as the search, and never "nothing" when something matched. */
  consistent?: boolean;
};

export type Turn = { say: string; viewing?: string; expect?: Expect };
export type Case = {
  id: string;
  group: string;
  title: string;
  who?: Who;
  mandate?: Partial<Mandate>;
  saved?: string[];
  ndas?: string[];
  ai?: Script;
  /** Not expected to pass until this phase (P2: tool-based interpretation; P3: actions). */
  phase?: "P2" | "P3";
  /** The portal search open before the first message (as the chat window sends it). */
  start?: string;
  /** Keep the answer cache from earlier conversations (cache tests only). */
  keepCache?: boolean;
  turns: Turn[];
};

/** Details of the confidential deals that must never reach an investor without an NDA. */
const CONFIDENTIAL = /Frankfurt|Warsaw|Poland|Ho Chi Minh|Vietnam|5\.40%|7\.40% .*Warsaw|€310m|€128m|off-market-100\d/;

export type Outcome = { say: string; res: AssistantResponse };

export async function converse(c: Case): Promise<Outcome[]> {
  llm.reset();
  if (!c.keepCache) clearAssistantCache();
  if (c.ai) llm.use(c.ai);
  const base = findUserById(IDS[c.who ?? "sarah"]);
  if (!base) throw new Error("unknown demo user");
  const user: User = c.mandate && base.mandate ? { ...base, mandate: { ...base.mandate, ...c.mandate } } : base;
  const ndas = Object.fromEntries((c.ndas ?? []).map((id) => [id, "2026-12-01T00:00:00.000Z"]));
  const listings = toListings(await getProperties(), user, ndas);
  const d = filterDefaultsFor(user);

  const out: Outcome[] = [];
  const history: ChatTurn[] = [];
  let last: AssistantResponse | undefined;
  for (const [i, t] of c.turns.entries()) {
    llm.turn = i;
    const lastQuery = last?.query ?? (last?.href?.startsWith("/portal") ? (last.href.split("?")[1] ?? "") : (c.start ?? ""));
    const req: AssistantRequest & { state?: unknown } = {
      message: t.say,
      current: lastQuery,
      history: history.slice(-6),
      saved: c.saved ?? [],
      viewing: t.viewing,
      lastAction: last?.action,
      state: (last as { state?: unknown } | undefined)?.state,
    };
    const res = await runAssistant(req, user, listings, d);
    out.push({ say: t.say, res });
    history.push({ role: "user", text: t.say }, { role: "assistant", text: res.reply });
    // The window keeps the last answer that carried a search or state.
    if (res.query != null || res.href || (res as { state?: unknown }).state) last = res;
  }
  return out;
}

const q = (href?: string, query?: string) =>
  new URLSearchParams(href?.startsWith("/portal") ? (href.split("?")[1] ?? "") : (query ?? ""));

/** Checks one turn; the message says which turn and what came back. */
export function check(o: Outcome, e: Expect, label: string) {
  const r = o.res as AssistantResponse & { send?: { kind?: string } | boolean; autoSend?: boolean };
  const why = `${label} "${o.say}" → ${JSON.stringify({ href: r.href, query: r.query, reply: r.reply.slice(0, 200), proposal: r.proposal })}`;
  if (e.route === "compare") expect(r.href?.startsWith("/compare"), why).toBe(true);
  if (e.route === "portal") expect(r.href?.startsWith("/portal") && !r.stay, why).toBe(true);
  if (e.route === "stay") expect(!r.href || r.stay === true, why).toBe(true);
  if (e.params) {
    const p = q(r.href, r.query);
    for (const [k, v] of Object.entries(e.params)) {
      if (v === null) expect(p.get(k), `${why} (${k} should be unset)`).toBeNull();
      else expect(p.get(k)?.toLowerCase(), `${why} (${k})`).toBe(v.toLowerCase());
    }
  }
  const ids = r.href?.startsWith("/compare") ? (new URLSearchParams(r.href.split("?")[1]).get("ids") ?? "").split(",") : [];
  if (e.ids) expect(ids, why).toEqual(e.ids);
  if (e.compareCount != null) expect(ids.length, why).toBe(e.compareCount);
  for (const re of e.reply ?? []) expect(r.reply, why).toMatch(re);
  for (const re of e.notReply ?? []) expect(r.reply, why).not.toMatch(re);
  if (e.proposal === null) expect(r.proposal, why).toBeUndefined();
  else if (e.proposal) {
    expect(r.proposal, why).toBeDefined();
    if (e.proposal.topic) expect(r.proposal?.topic, why).toBe(e.proposal.topic);
    if (e.proposal.propertyId !== undefined) expect(r.proposal?.propertyId ?? null, why).toBe(e.proposal.propertyId);
    if (e.proposal.when) expect(r.proposal?.when ?? "", why).toMatch(e.proposal.when);
  }
  if (e.send) expect(r.autoSend, why).toBe(true);
  if (e.sendsMeeting) expect(typeof r.send === "object" && r.send?.kind === "meeting", why).toBe(true);
  if (e.noLeak) expect(r.reply, why).not.toMatch(CONFIDENTIAL);
  if (e.count != null) expect(r.count, why).toBe(e.count);
  if (e.consistent) {
    const said = r.reply.match(/(\d+) (?:opportunity matches|opportunities match)/);
    if (r.count) {
      expect(said?.[1], `${why} (reply count)`).toBe(String(r.count));
      expect(r.reply, `${why} (no "nothing" with results)`).not.toMatch(/\bnothing matches\b|\bno (properties|listings|deals|opportunities)\b|\bzero\b/i);
    } else expect(r.reply, why).toMatch(/Nothing matches/);
  }
  if (e.aiSaw) {
    const seen = llm.prompts.filter((p) => p.job === "smart").map((p) => p.messages.map((m) => m.content).join("\n")).join("\n");
    for (const re of e.aiSaw) expect(seen, `${why} (AI was shown)`).toMatch(re);
  }
}
