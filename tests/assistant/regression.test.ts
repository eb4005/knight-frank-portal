import { describe, expect, it } from "vitest";
import { CACHE_CASES, CASES, DEMO, REPORTED_CASES } from "./cases";
import { check, converse, type Case } from "./harness";
import { llm } from "./llm-mock";

// Cases tagged P2 or P3 need work after P1 (tool-based interpretation, real
// actions). They run as "expected to fail", so the suite stays green while
// still showing them; `KF_BASELINE=1` runs every case as a plain test, to
// record what passes today.
const baseline = !!process.env.KF_BASELINE;

function run(c: Case) {
  const test = c.phase && !baseline ? it.fails : it;
  test(`${c.id} [${c.group}] ${c.title}${c.phase ? ` (${c.phase})` : ""}`, async () => {
    const out = await converse(c);
    c.turns.forEach((t, i) => t.expect && check(out[i], t.expect, `turn ${i + 1}`));
  });
}

describe("assistant regression set", () => CASES.forEach(run));
describe("context-sensitive cache", () => CACHE_CASES.forEach(run));
describe("the 11-turn conversation", () => run(DEMO));
describe("reported conversation and filter management", () => REPORTED_CASES.forEach(run));

describe("response cache", () => {
  const c: Case = {
    id: "K1",
    keepCache: true,
    group: "cache",
    title: "",
    ai: { understand: [{ tool: "search", mode: "new", set: { regions: ["asia"], assets: ["hotels"] } }], reply: "Asian hotels." },
    turns: [{ say: "hotels in asia please" }],
  };
  it("K1 the same question in the same context is answered from the cache (no AI calls)", async () => {
    const first = await converse({ ...c, keepCache: false });
    const second = await converse(c);
    expect(llm.prompts.length).toBe(0);
    expect(second[0].res.reply).toBe(first[0].res.reply);
  });
  it("K2 the same words with a different open search are not", async () => {
    await converse(c);
    const other = await converse({ ...c, start: "region=europe" });
    expect(llm.prompts.length).toBeGreaterThan(0);
    expect(other[0].res.href).toContain("region=asia");
  });
});
