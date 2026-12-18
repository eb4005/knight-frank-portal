// Stands in for @anthropic-ai/sdk, so the real client code (lib/assistant/llm.ts)
// runs in tests without ever reaching Claude. A test scripts what each call
// returns, and can read back every request that would have been sent.

class APIError extends Error {
  status?: number;
  constructor(status?: number, message = "scripted failure") {
    super(message);
    this.status = status;
  }
}
class APIConnectionError extends APIError {}
class APIConnectionTimeoutError extends APIConnectionError {}

type Params = { system: string | { type: "text"; text: string; cache_control?: unknown }[]; messages: { role: string; content: string }[] };
type Failure = { $: "timeout" | "429" | "refusal" | "cutoff" | "500" };
/** An object is sent as JSON, a string as it is; `null` or a failure makes the call fail. A function gets the message the AI was sent. */
export type Out = object | string | null | ((content: string) => object | string | null);

export const systemText = (p: Params) => (typeof p.system === "string" ? p.system : p.system.map((b) => b.text).join("\n"));

export const sdk = {
  calls: [] as { job: "understand" | "reply"; p: Params; turn: number }[],
  understand: [] as Out[],
  reply: null as Out,
  turn: 0,
};

export default class FakeAnthropic {
  static APIError = APIError;
  static APIConnectionError = APIConnectionError;
  static APIConnectionTimeoutError = APIConnectionTimeoutError;
  constructor(opts: { apiKey?: string }) {
    if (!/^FAKE/.test(opts.apiKey ?? "")) throw new Error("A real API key must never be used in tests");
  }
  messages = {
    create: async (p: Params) => {
      const job = systemText(p).startsWith("You decide what") ? "understand" : "reply";
      sdk.calls.push({ job, p, turn: sdk.turn });
      let o = job === "understand" ? sdk.understand[sdk.turn] : sdk.reply;
      if (typeof o === "function") o = (o as (c: string) => object | string | null)(p.messages[p.messages.length - 1].content);
      const fail = o && typeof o === "object" && "$" in o ? (o as Failure).$ : o == null ? "429" : null;
      if (fail === "timeout") throw new APIConnectionTimeoutError();
      if (fail === "429" || fail === "500") throw new APIError(Number(fail));
      return {
        stop_reason: fail === "refusal" ? "refusal" : fail === "cutoff" ? "max_tokens" : "end_turn",
        usage: { input_tokens: 0, output_tokens: 0 },
        content: [{ type: "text", text: typeof o === "string" ? o : JSON.stringify(o) }],
      };
    },
  };
}
