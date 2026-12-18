// A scripted stand-in for the AI. A test sets `enabled` and gives, per turn,
// what the "understand" call returns (JSON) and what the reply call returns.
// Every prompt is recorded, so a test can check what the model was shown.

type Msg = { role: string; content: string };
export type Script = {
  /** What call #1 returns for each turn (an object is sent as JSON; a string is sent as is, e.g. broken JSON; null = the AI failed, as on an HTTP 429). */
  understand?: (object | string | null)[];
  /** What call #2 returns; a function receives the DATA the model was given. */
  reply?: string | null | ((data: string) => string);
};

export const llm = {
  enabled: false,
  script: {} as Script,
  turn: 0,
  /** What the real client would report for the last failure (see llm.ts lastFailure). */
  failure: null as string | null,
  prompts: [] as { job: string; messages: Msg[] }[],
  reset() {
    this.enabled = false;
    this.script = {};
    this.turn = 0;
    this.failure = null;
    this.prompts = [];
  },
  use(script: Script) {
    this.reset();
    this.enabled = true;
    this.script = script;
  },
  async handle(messages: Msg[], opts: { job: "fast" | "smart"; json?: boolean }) {
    this.prompts.push({ job: opts.job, messages });
    if (opts.json) {
      const out = this.script.understand?.[this.turn];
      this.failure = out == null ? "openai/gpt-oss-20b HTTP 429 (rate limit)" : null;
      return out == null ? null : typeof out === "string" ? out : JSON.stringify(out);
    }
    const r = this.script.reply;
    if (typeof r === "function") return r(messages[messages.length - 1].content);
    return r ?? null;
  },
};
