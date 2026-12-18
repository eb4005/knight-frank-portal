import "server-only";
import { parseFilters, type FilterDefaults, type Filters, type Listing, toQuery } from "@/lib/filters";
import type { User } from "@/lib/types";
import { execute, type Executed } from "./execute";
import { interpret, type TurnContext } from "./interpret";
import { contradiction, countLine, leaksInstructions, offMarketLine, respondAbout, respondResults, templateAbout, templateResults } from "./respond";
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
// ASSISTANT_CACHE=off turns it off (used while diagnosing).
const CACHE_ON = process.env.ASSISTANT_CACHE !== "off";
const cache = new Map<string, { at: number; value: AssistantResponse }>();

/** Empties the answer cache (tests: each scripted conversation starts clean). */
export function clearAssistantCache() {
  cache.clear();
}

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
  const hit = CACHE_ON ? cache.get(key) : undefined;
  if (hit && Date.now() - hit.at < CACHE_MS) {
    trace({ message: req.message, cache: "hit", source: hit.value.source, query: hit.value.query, count: hit.value.count });
    return hit.value;
  }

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

  const { call, source, aiFailed } = await interpret(ctx);
  const done = await execute(call, ctx);
  const value = await respond(req.message, done, source);
  // An AI outage is said plainly, so it is never mistaken for an empty search.
  if (aiFailed && (done.draft.kind !== "fixed" || value.count != null)) value.reply += "\n\n(The AI service didn't respond just now, so the built-in search answered. The results and figures above are exact.)";
  else if (aiFailed && done.draft.kind === "fixed" && /couldn't work out/.test(value.reply)) value.reply = "The AI service didn't respond just now, and the built-in search couldn't read that request. Please try again in a moment, or name a region, asset class, yield or price.";

  trace({
    message: req.message,
    cache: CACHE_ON ? "miss" : "off",
    stateIn: state.filters,
    interpretedBy: source,
    aiFailed,
    tool: call.tool,
    args: call.tool === "search" || call.tool === "compare" ? { ...call, filters: call.filters ? stateFiltersOf(call.filters, d) : undefined } : call,
    repliedBy: value.source,
    href: value.href,
    count: value.count,
    shown: value.state?.shownIds,
    stateOut: value.state?.filters,
  });
  if (CACHE_ON && value.source === "ai") {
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
    const text = await respondAbout(message, draft.facts);
    const ai = text && !leaksInstructions(text) ? text : null;
    by = ai ? "ai" : source === "ai" ? "fallback" : source;
    reply = ai ?? templateAbout(draft.facts);
  } else {
    // The count, the filters and any zero-result notice come from the search
    // itself; the AI only adds commentary on the listed deals. Off-market deals
    // are described by the app, not the AI: it could guess a confidential detail.
    // An AI text that contradicts the search (another count, "nothing matched",
    // an amount in another currency) is thrown away for the built-in summary.
    const f = draft.filters;
    let ai = source === "ai" && draft.facts.rows.length > 0 ? await respondResults(message, draft.action, { ...draft.facts, note: "", lockedInResults: 0, lockedHiddenByDetailFilters: 0 }) : null;
    const wrong = ai ? contradiction(ai, draft.facts, f) : null;
    if (wrong) {
      trace({ message, rejectedAiReply: wrong });
      ai = null;
    }
    if (ai) reply = [countLine(draft.facts), ai, offMarketLine(draft.offMarket, f), draft.note].filter(Boolean).join("\n\n");
    else {
      if (source === "ai" && draft.facts.total > 0) console.warn(`assistant: ${wrong ? "AI reply contradicted the search" : "AI reply failed"}, used the built-in summary`);
      reply = templateResults(draft.action, { ...draft.facts, note: draft.note });
      if (source === "ai" && draft.facts.total > 0) by = "fallback";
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

/** Development-only trace of one turn (or ASSISTANT_DEBUG=1). Never logs keys,
 * confidential details or the investor's profile: deal ids and filters only. */
function trace(t: Record<string, unknown>) {
  if (process.env.NODE_ENV === "production" && !process.env.ASSISTANT_DEBUG) return;
  console.info(`[assistant:trace] ${JSON.stringify(t)}`);
}

function stateFiltersOf(f: Filters, d: FilterDefaults) {
  return toQuery(f, d);
}
