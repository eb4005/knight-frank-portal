import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { lastJsonObject } from "./json";

// The one place that talks to an AI service: Claude, through Anthropic's
// official SDK. Nothing else in the app knows which model answered, so changing
// model or provider later only touches this file and the environment variables.
//
// The key is read from a server environment variable and never reaches the browser.

/** `cache`: a system text that never changes, so Claude can reuse it between requests at a lower price. */
export type LlmMessage = { role: "system" | "user" | "assistant"; content: string; cache?: boolean };

/** Two jobs: "fast" turns a message into an action (a small JSON task); "smart" writes the reply. */
export type Job = "fast" | "smart";

/** One turn's view of the AI. It belongs to that request, so two users' errors never mix. */
export type Health = { failed?: string };

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
/** Low effort: less thinking per answer, so replies are quicker and cheaper. */
const EFFORT = "low";
/** Thinking counts towards the output limit, so every request gets room for it. */
const THINKING_ROOM = 2000;
/** The built-in rules take over after this; a person is waiting in the chat. */
const TIMEOUT_MS = 12_000;

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
// Retries are decided below, not by the SDK (it would also repeat a timeout).
const anthropic = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 0 }));

// After a confirmed outage the AI is left alone for a short while, so people
// aren't kept waiting (and nothing is spent) on requests that will fail.
const PAUSE_MS = 30_000;
const outage = { inARow: 0, until: 0 };
export function resetOutage() {
  outage.inARow = 0;
  outage.until = 0;
}

/**
 * One chat request. `json: true` returns a single JSON object as text.
 * Returns null on any failure (no key, network, rate limit, timeout, refusal,
 * cut-off answer) with the reason in `health.failed`, and the caller falls back
 * to the built-in parser. Never throws.
 */
export async function chat(messages: LlmMessage[], opts: { job: Job; json?: boolean; maxTokens?: number; timeoutMs?: number; health?: Health }) {
  const health = opts.health ?? {};
  if (!aiConfigured()) return null;
  if (Date.now() < outage.until) {
    health.failed = `${MODEL} paused after an outage`;
    return null;
  }
  // Claude takes the instructions separately, and a conversation starts with the user.
  const system = messages.flatMap((m) => (m.role === "system" ? [{ type: "text" as const, text: m.content, ...(m.cache ? { cache_control: { type: "ephemeral" as const } } : {}) }] : []));
  const turns = messages.flatMap((m) => (m.role === "system" ? [] : [{ role: m.role, content: m.content }]));
  while (turns[0]?.role === "assistant") turns.shift();
  const send = () =>
    anthropic().messages.create(
      { model: MODEL, max_tokens: (opts.maxTokens ?? 1200) + THINKING_ROOM, system, messages: turns, output_config: { effort: EFFORT } },
      { timeout: opts.timeoutMs ?? TIMEOUT_MS },
    );
  try {
    const started = Date.now();
    // One more try only for a quick server-side hiccup; never after a timeout, a rate limit or a bad key.
    const res = await send().catch((e) => {
      if (isHiccup(e) && Date.now() - started < 3_000) return send();
      throw e;
    });
    resetOutage();
    if (process.env.NODE_ENV !== "production" || process.env.ASSISTANT_DEBUG) {
      const u = res.usage;
      console.info(`[assistant] ${MODEL} (${opts.job}): ${u.input_tokens} in, ${u.cache_read_input_tokens ?? 0} from cache, ${u.cache_creation_input_tokens ?? 0} to cache, ${u.output_tokens} out`);
    }
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") {
      health.failed = `${MODEL} stopped early (${res.stop_reason})`;
      console.error(`[assistant] ${health.failed}`);
      return null;
    }
    let text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    if (opts.json) text = lastJsonObject(text) ?? "";
    if (!text) health.failed = `${MODEL} returned no readable answer`;
    return text || null;
  } catch (e) {
    health.failed =
      e instanceof Anthropic.APIConnectionTimeoutError
        ? `${MODEL} timeout`
        : e instanceof Anthropic.APIError && e.status
          ? `${MODEL} HTTP ${e.status}${e.status === 429 ? " (rate limit)" : ""}`
          : `${MODEL} network error`;
    // A refused key or request won't fix itself; anything else counts as an outage the second time running.
    const refused = e instanceof Anthropic.APIError && [400, 401, 403].includes(e.status ?? 0);
    if (++outage.inARow >= 2 || refused) outage.until = Date.now() + PAUSE_MS;
    console.error(`[assistant] ${health.failed}:`, e instanceof Error ? e.message.slice(0, 300) : "unknown error");
    return null;
  }
}

function isHiccup(e: unknown) {
  if (e instanceof Anthropic.APIConnectionTimeoutError) return false;
  if (e instanceof Anthropic.APIError && e.status) return e.status >= 500;
  return e instanceof Anthropic.APIError;
}
