import "server-only";

// The one place that talks to an AI service. Today: Groq (free tier), through
// its OpenAI-compatible chat API. Switching provider later (e.g. to Claude)
// means adding a branch here and changing environment variables; nothing else
// in the app knows which model answered.
//
// The key is read from a server environment variable and never reaches the browser.

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

type Provider = { name: string; url: string; key: string; model: string };

function provider(): Provider | null {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  return {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key,
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  };
}

export const aiConfigured = () => provider() !== null;

/**
 * One chat request. `json: true` asks for a single JSON object back.
 * Returns null on any failure (no key, network, rate limit, timeout), and the
 * caller falls back to the built-in parser. Never throws.
 */
export async function chat(messages: LlmMessage[], opts: { json?: boolean; maxTokens?: number } = {}) {
  const p = provider();
  if (!p) return null;
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: p.model,
        messages,
        temperature: 0,
        max_completion_tokens: opts.maxTokens ?? 1200,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error(`[assistant] ${p.name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return null;
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch (e) {
    console.error(`[assistant] ${p.name} request failed:`, e instanceof Error ? e.message : e);
    return null;
  }
}
