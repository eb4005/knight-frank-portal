import { clearAssistantCache, runAssistant } from "@/lib/assistant/run";
import type { AssistantResponse } from "@/lib/assistant/types";
import type { ChatTurn } from "@/lib/assistant/types";
import type { NdaRecord } from "@/lib/nda";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getProperties } from "@/lib/properties";
import type { Mandate, Property } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { sdk, type Out } from "./fake-sdk";

// Runs a conversation through the whole assistant, including the real AI client,
// on the fake SDK. Used by the audit scenarios and the tests written after it.

export const EU = { regions: ["europe"], assets: ["industrial"] };
export const eu = { tool: "search", mode: "new", set: EU };
export const OK = "Coslada Urban Logistics leads on yield.";

type Say = string | { m: string; viewing?: string; current?: string };
export type Chat = { who?: string; say: Say[]; ai?: Out[]; reply?: Out; saved?: string[]; ndas?: string[]; mandate?: Partial<Mandate>; off?: boolean; keep?: boolean; deals?: Property[] };
export type Answer = AssistantResponse & { q: Record<string, string>; calls: number };

export async function chat(o: Chat): Promise<Answer[]> {
  sdk.calls = [];
  sdk.understand = o.ai ?? [];
  sdk.reply = o.reply === undefined ? OK : o.reply;
  if (!o.keep) clearAssistantCache();
  process.env.ANTHROPIC_API_KEY = o.off ? "" : "FAKE-test";
  const base = findUserById(o.who ?? "u1")!;
  const user = o.mandate && base.mandate ? { ...base, mandate: { ...base.mandate, ...o.mandate } } : base;
  const ndas = Object.fromEntries((o.ndas ?? []).map((id) => [id, "2026-12-01T00:00:00Z"])) as NdaRecord;
  const listings = toListings(o.deals ?? (await getProperties()), user, ndas);
  const d = filterDefaultsFor(user);
  const out: Answer[] = [];
  const history: ChatTurn[] = [];
  let last: AssistantResponse | undefined;
  for (const [i, s0] of o.say.entries()) {
    const s = typeof s0 === "string" ? { m: s0 } : s0;
    sdk.turn = i;
    const before = sdk.calls.length;
    const r = await runAssistant(
      { message: s.m, current: ("current" in s ? s.current : undefined) ?? last?.query ?? "", history: history.slice(-6), saved: o.saved ?? [], viewing: "viewing" in s ? s.viewing : undefined, lastAction: last?.action, state: last?.state },
      user,
      listings,
      d,
    );
    history.push({ role: "user", text: s.m }, { role: "assistant", text: r.reply });
    if (r.query != null || r.href || r.state) last = r;
    out.push({ ...r, q: Object.fromEntries(new URLSearchParams(r.query ?? "")), calls: sdk.calls.length - before });
  }
  return out;
}
