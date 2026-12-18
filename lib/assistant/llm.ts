import "server-only";

// The one place that talks to an AI service. Today: Groq (free tier), through
// its OpenAI-compatible chat API. Switching provider later (e.g. to Claude)
// means adding a branch here and changing environment variables; nothing else
// in the app knows which model answered.
//
// The key is read from a server environment variable and never reaches the browser.

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

/**
 * Two jobs, two models. "fast" turns a question into filters (a small JSON
 * task); "smart" writes the reply. On Groq's free tier each model has its own
 * allowance (about 100 requests a day and 8,000 tokens a minute), so splitting
 * the work doubles how many questions the demo can answer.
 */
export type Job = "fast" | "smart";
type Provider = { name: string; url: string; key: string; models: Record<Job, string> };

function provider(): Provider | null {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  return {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key,
    models: {
      fast: process.env.GROQ_FAST_MODEL || "openai/gpt-oss-20b",
      smart: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    },
  };
}

export const aiConfigured = () => provider() !== null;

/** Why the last AI request failed ("rate-limited", "timeout"...), for the diagnostic trace. No keys or bodies. */
let failure: string | null = null;
export const lastFailure = () => failure;

// When a model's daily allowance runs out, skip it for a while instead of
// asking again on every question. (Per server instance.)
const resting = new Map<string, number>();
const REST_MS = 30 * 60_000;

/**
 * One chat request. `json: true` asks for a single JSON object back.
 * If the reply model ("smart") is out of quota or fails, the smaller model
 * writes the reply instead, so answers keep coming from the AI.
 * Returns null on any failure (no key, network, rate limit, timeout), and the
 * caller falls back to the built-in parser. Never throws.
 */
export async function chat(
  messages: LlmMessage[],
  opts: { job: Job; json?: boolean; maxTokens?: number; effort?: "low" | "medium" },
) {
  const p = provider();
  if (!p) return null;
  const models = [...new Set([p.models[opts.job], p.models.fast])];
  for (const model of models) {
    if ((resting.get(model) ?? 0) > Date.now()) continue;
    let text = await request(p, model, messages, opts);
    // The model sometimes produces JSON the API rejects (HTTP 400
    // json_validate_failed); one more try usually succeeds.
    if (!text && opts.json && failure?.includes("invalid JSON")) text = await request(p, model, messages, opts);
    if (text) return text;
  }
  return null;
}

async function request(
  p: Provider,
  model: string,
  messages: LlmMessage[],
  opts: { job: Job; json?: boolean; maxTokens?: number; effort?: "low" | "medium" },
) {
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0,
        max_completion_tokens: opts.maxTokens ?? 1200,
        // gpt-oss models "think" before answering; less thinking = fewer tokens used.
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: opts.effort ?? "low" } : {}),
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      console.error(`[assistant] ${p.name} ${model} ${res.status}: ${body}`);
      if (res.status === 429 && /per day/i.test(body)) resting.set(model, Date.now() + REST_MS);
      failure = `${model} HTTP ${res.status}${res.status === 429 ? (/per day/i.test(body) ? " (daily quota)" : " (rate limit)") : /json_validate_failed/.test(body) ? " (invalid JSON)" : ""}`;
      return null;
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { total_tokens?: number };
    };
    if (process.env.NODE_ENV !== "production" || process.env.ASSISTANT_DEBUG) {
      console.info(`[assistant] ${model} (${opts.job}): ${data.usage?.total_tokens ?? "?"} tokens`);
    }
    const text = data.choices?.[0]?.message?.content?.trim();
    failure = text ? null : `${model} returned no text`;
    return text || null;
  } catch (e) {
    console.error(`[assistant] ${p.name} request failed:`, e instanceof Error ? e.message : e);
    failure = `${model} ${e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network error"}`;
    return null;
  }
}
