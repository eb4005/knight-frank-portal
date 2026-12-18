import "server-only";
import { parseFilters, type FilterDefaults, type Filters, type Listing, toQuery } from "@/lib/filters";
import type { User } from "@/lib/types";
import { answers, fingerprint, readings } from "./cache";
import { execute, type Executed } from "./execute";
import { interpret, type TurnContext } from "./interpret";
import { resetOutage } from "./llm";
import { placesOf } from "./places";
import { aboutText, offMarketLine, resultsText, templateAbout, templateResults } from "./respond";
import { sanitizeState, stateKey } from "./state";
import type { AssistantRequest, AssistantResponse } from "./types";

// One turn of the assistant, as a pipeline of separate steps:
//   0. context   – the listings this user may see, and the conversation state (re-checked)
//   1. interpret – the message becomes one typed tool call (interpret.ts)
//   2. execute   – the portal's own business logic runs it (execute.ts)
//   3. respond   – the app writes the reply from the results; the AI adds to it
//                  only when the investor asked for a view, and its text is
//                  fact-checked against the data first (respond.ts, grounding.ts)
// The AI never searches or invents listings, and never sees confidential details.

/** Empties the caches and forgets an outage (tests: each scripted conversation starts clean). */
export function clearAssistantCache() {
  answers.clear();
  readings.clear();
  resetOutage();
}

export async function runAssistant(req: AssistantRequest, user: User, listings: Listing[], d: FilterDefaults): Promise<AssistantResponse> {
  const state = sanitizeState(req.state, listings, d, req.current);
  // Everything an answer depends on: who asks, their mandate, what they may
  // see right now (prices, NDAs), and the whole conversation state.
  const key = JSON.stringify([user.id, user.mandate, fingerprint(listings), req.message.toLowerCase(), stateKey(state), req.history.slice(-6), req.saved, req.viewing, req.lastAction]);
  const hit = answers.get(key);
  if (hit) {
    const value = JSON.parse(hit) as AssistantResponse;
    trace({ message: req.message, cache: "hit", source: value.source, query: value.query, count: value.count });
    return value;
  }

  const start: TurnContext = { req, user, listings, d, state, prev: parseFilters(new URLSearchParams(state.filters), d), places: placesOf(listings), health: {} };
  const { call, source, rest, ctx } = await interpret(start);
  const aiFailed = ctx.health.failed;
  const done = await execute(call, ctx, rest);
  const value = await respond(ctx, done, source);
  // An AI outage is said plainly, so it is never mistaken for an empty search.
  if (aiFailed && (done.draft.kind !== "fixed" || value.count != null)) value.reply += "\n\n(The AI service didn't respond just now, so the built-in search answered. The results and figures above are exact.)";
  else if (aiFailed && done.draft.kind === "fixed" && /couldn't work out/.test(value.reply)) value.reply = "The AI service didn't respond just now, and the built-in search couldn't read that request. Please try again in a moment, or name a region, asset class, yield or price.";

  trace({
    message: req.message,
    cache: "miss",
    stateIn: state.filters,
    interpretedBy: source,
    aiFailed,
    tool: call.tool,
    args: call.tool === "search" || call.tool === "compare" ? { ...call, filters: call.filters ? queryOf(call.filters, d) : undefined } : call,
    rest,
    repliedBy: value.source,
    href: value.href,
    count: value.count,
    shown: value.state?.shownIds,
    stateOut: value.state?.filters,
  });
  // Only answers about deals are reused, never a request, its status or a confirmation.
  const reusable = (call.tool === "search" || call.tool === "compare" || call.tool === "explain") && !value.proposal && !value.favourites;
  if (source === "ai" && reusable && !ctx.health.failed) answers.set(key, JSON.stringify(value));
  return value;
}

async function respond(ctx: TurnContext, done: Executed, source: AssistantResponse["source"]): Promise<AssistantResponse> {
  const { draft, response, state, tail } = done;
  // The AI writes only when it read the message, the app's figures don't already answer it, and it hasn't failed this turn.
  const ask = source === "ai" && !ctx.health.failed;
  let reply: string;
  let text: string | null = null;
  if (draft.kind === "fixed") reply = draft.reply;
  else if (draft.kind === "about") {
    if (ask && !draft.factsOnly && !draft.facts.rank) text = await aboutText(ctx, draft);
    reply = text ?? templateAbout(draft.facts);
    if (text && draft.facts.confidentialNotShown) reply += `\n\n${draft.facts.confidentialNotShown} off-market ${draft.facts.confidentialNotShown === 1 ? "deal needs" : "deals need"} an NDA before I can discuss ${draft.facts.confidentialNotShown === 1 ? "it" : "them"}.`;
  } else {
    if (ask && draft.analysis && draft.deals.length) text = await resultsText(ctx, draft);
    reply = [templateResults(draft.action, draft.facts, text), offMarketLine(draft.offMarket, draft.filters), draft.note].filter(Boolean).join("\n\n");
  }
  return {
    ...response,
    reply: [reply, tail].filter(Boolean).join("\n\n"),
    source: text ? "ai" : source === "ai" ? "app" : source,
    // Older fields the chat window still reads.
    query: state.filters,
    action: state.lastAction === "compare" && state.view === "compare" ? "compare" : "search",
    state,
  };
}

/** Development-only trace of one turn (or ASSISTANT_DEBUG=1). Never logs keys,
 * confidential details or the investor's profile: deal ids and filters only. */
export function trace(t: Record<string, unknown>) {
  if (process.env.NODE_ENV === "production" && !process.env.ASSISTANT_DEBUG) return;
  console.info(`[assistant:trace] ${JSON.stringify(t)}`);
}

const queryOf = (f: Filters, d: FilterDefaults) => toQuery(f, d);
