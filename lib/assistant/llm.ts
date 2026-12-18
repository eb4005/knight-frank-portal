import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// The one place that talks to an AI service: Claude, through Anthropic's
// official SDK. Nothing else in the app knows which model answered, so changing
// model or provider later only touches this file and the environment variables.
//
// The key is read from a server environment variable and never reaches the browser.

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

/** Two jobs: "fast" turns a message into an action (a small JSON task); "smart" writes the reply. */
export type Job = "fast" | "smart";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
/** Low effort: less thinking per answer, so replies are quicker and cheaper. */
const EFFORT = "low";
/** Thinking counts towards the output limit, so every request gets room for it. */
const THINKING_ROOM = 2000;

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 }));

/** Why the last AI request failed ("HTTP 429", "timeout"...), for the diagnostic trace. No keys or bodies. */
let failure: string | null = null;
export const lastFailure = () => failure;

/**
 * One chat request. `json: true` returns a single JSON object as text.
 * Returns null on any failure (no key, network, rate limit, timeout, refusal,
 * cut-off answer), and the caller falls back to the built-in parser. Never throws.
 */
export async function chat(messages: LlmMessage[], opts: { job: Job; json?: boolean; maxTokens?: number }) {
  if (!aiConfigured()) return null;
  // Claude takes the instructions separately, and a conversation starts with the user.
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const turns = messages.flatMap((m) => (m.role === "system" ? [] : [{ role: m.role, content: m.content }]));
  while (turns[0]?.role === "assistant") turns.shift();
  try {
    const res = await anthropic().messages.create({
      model: MODEL,
      max_tokens: (opts.maxTokens ?? 1200) + THINKING_ROOM,
      system,
      messages: turns,
      output_config: { effort: EFFORT },
    });
    if (process.env.NODE_ENV !== "production" || process.env.ASSISTANT_DEBUG) {
      console.info(`[assistant] ${MODEL} (${opts.job}): ${res.usage.input_tokens} in, ${res.usage.output_tokens} out`);
    }
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") {
      failure = `${MODEL} stopped early (${res.stop_reason})`;
      console.error(`[assistant] ${failure}`);
      return null;
    }
    let text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    // Only the object itself, without any code fence around it.
    if (opts.json) text = text.slice(Math.max(0, text.indexOf("{")), text.lastIndexOf("}") + 1);
    failure = text ? null : `${MODEL} returned no text`;
    return text || null;
  } catch (e) {
    failure =
      e instanceof Anthropic.APIConnectionTimeoutError
        ? `${MODEL} timeout`
        : e instanceof Anthropic.APIError && e.status
          ? `${MODEL} HTTP ${e.status}${e.status === 429 ? " (rate limit)" : ""}`
          : `${MODEL} network error`;
    console.error(`[assistant] ${failure}:`, e instanceof Error ? e.message.slice(0, 300) : "unknown error");
    return null;
  }
}
