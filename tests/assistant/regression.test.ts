import { describe, it } from "vitest";
import { CACHE_CASES, CASES, DEMO } from "./cases";
import { check, converse, type Case } from "./harness";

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
