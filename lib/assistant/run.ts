import "server-only";
import { parseFilters, type FilterDefaults, type Listing } from "@/lib/filters";
import type { User } from "@/lib/types";
import { execute, type Executed } from "./execute";
import { interpret, type TurnContext } from "./interpret";
import { offMarketLine, respondAbout, respondResults, templateAbout, templateResults } from "./respond";
import { sanitizeState, stateKey } from "./state";
import type { AssistantRequest, AssistantResponse } from "./types";

// One turn of the assistant, as a pipeline of separate steps:
//   0. context   – the listings this user may see, and the conversation state (re-checked)
//   1. interpret – the message becomes one typed tool call (interpret.ts)
//   2. execute   – the portal's own business logic runs it (execute.ts)
//   3. respond   – the AI (or a template) writes the reply from the results (respond.ts)
// Each step takes and returns plain data, so they can later be nodes in a graph.
// The AI never searches or invents listings, and never sees confidential details.

// Recent AI answers, so repeating a question (as in a demo) costs no AI quota.
// The key is everything the answer depends on, the conversation state included,
// so the same words in a different context are never answered from the cache.
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: AssistantResponse }>();

export async function runAssistant(
  req: AssistantRequest,
  user: User,
  listings: Listing[],
  d: FilterDefaults,
): Promise<AssistantResponse> {
  const state = sanitizeState(req.state, listings, d, req.current);
  const key = JSON.stringify([
    user.id,
    listings.filter((l) => !l.locked).length,
    user.mandate,
    req.message.toLowerCase(),
    stateKey(state),
    req.history.slice(-6),
    req.saved,
    req.viewing,
    req.lastAction,
  ]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const ctx: TurnContext = {
    req,
    user,
    listings,
    d,
    state,
    prev: parseFilters(new URLSearchParams(state.filters), d),
    cities: [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.city])))],
    countries: [...new Set(listings.flatMap((l) => (l.locked ? [] : [l.property.country])))].sort(),
  };

  const { call, source } = await interpret(ctx);
  const done = await execute(call, ctx);
  const value = await respond(req.message, done, source);

  if (value.source === "ai") {
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return value;
}

async function respond(message: string, done: Executed, source: AssistantResponse["source"]): Promise<AssistantResponse> {
  const { draft, response, state } = done;
  let reply: string;
  let by = source;
  if (draft.kind === "fixed") {
    reply = draft.reply;
  } else if (draft.kind === "about") {
    const ai = await respondAbout(message, draft.facts);
    by = ai ? "ai" : source === "ai" ? "fallback" : source;
    reply = ai ?? templateAbout(draft.facts);
  } else {
    // Off-market deals are described by the app, not the AI: it could guess a
    // detail (a country, a yield) that is confidential.
    const ai = source === "ai" ? await respondResults(message, draft.action, { ...draft.facts, note: "", lockedInResults: 0, lockedHiddenByDetailFilters: 0 }) : null;
    if (ai) reply = [ai, offMarketLine(draft.offMarket, draft.filters), draft.note].filter(Boolean).join("\n\n");
    else {
      if (source === "ai") console.warn("assistant: AI reply failed, used the built-in summary");
      reply = templateResults(draft.action, { ...draft.facts, note: draft.note });
      by = source === "ai" ? "fallback" : source;
    }
  }
  return {
    ...response,
    reply,
    source: by,
    // Older fields the chat window still reads.
    query: state.filters,
    action: state.lastAction === "compare" && state.view === "compare" ? "compare" : "search",
    state,
  };
}
