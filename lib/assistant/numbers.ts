import type { Filters } from "@/lib/filters";

// Numbers as people say them: "a hundred million", "half a billion", "raise my
// budget by 20%". Everything here is arithmetic in code; the AI never calculates.

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const WORD = `(?:${[...ONES].reverse().concat(TENS, "hundred", "an?").join("|")})\\b`;
const SEQ = `${WORD}(?:(?:[ -]| and | point )${WORD})*`;
const UNIT = "(?:million|billion|thousand|bn|mn|m)\\b";
const PERCENT = "(?:%|per ?cent\\b|pct\\b)";

/** "two hundred and fifty" → 250; null when the words don't make one number. */
function value(words: string): number | null {
  const [whole, decimals] = words.split(" point ");
  let n = 0;
  for (const w of whole.split(/[ -]+/)) {
    if (w === "and") continue;
    if (w === "a" || w === "an") n += 1;
    else if (w === "hundred") n = (n || 1) * 100;
    else if (ONES.includes(w)) n += ONES.indexOf(w);
    else if (TENS.includes(w)) n += (TENS.indexOf(w) + 2) * 10;
    else return null;
  }
  if (decimals == null) return n;
  const digits = decimals.split(/[ -]+/).map((w) => ONES.indexOf(w));
  return digits.every((x) => x >= 0 && x <= 9) ? Number(`${n}.${digits.join("")}`) : null;
}

const swap = (s: string, plus = 0) => {
  const t = s.trim();
  const n = /^\d/.test(t) ? Number(t) : value(t);
  return n == null ? s : String(n + plus);
};

/** Number words in front of an amount, a percentage or after "yield", as digits. Expects lower case. */
export function wordsToDigits(text: string): string {
  return (
    text
      // "between fifty and a hundred million", "50 to 150m": the unit belongs to both.
      .replace(new RegExp(`\\bbetween (\\S?)(${SEQ}|\\d[\\d.]*) and (\\S?)(${SEQ}|\\d[\\d.]*) ?(${UNIT}|${PERCENT})`, "g"), (_, p, a, q, b, u) => `between ${p}${swap(a)} ${u} and ${q}${swap(b)} ${u}`)
      .replace(new RegExp(`(\\d[\\d.]*) ?(?:to|-|–) ?([€£$]?)(\\d[\\d.]*) ?(${UNIT}|${PERCENT})`, "g"), (_, a, p, b, u) => `${a} ${u} to ${p}${b} ${u}`)
      .replace(/\bhalf (?:of )?an? (million|billion)\b/g, "0.5 $1")
      .replace(/\b(?:a )?quarter (?:of )?(?:an? )?(million|billion)\b/g, "0.25 $1")
      .replace(/\bthree[- ]quarters (?:of )?(?:an? )?(million|billion)\b/g, "0.75 $1")
      .replace(new RegExp(`\\b(${SEQ}|\\d+) and a half ?(million|billion|${PERCENT})`, "g"), (_, n, u) => `${swap(n, 0.5)} ${u}`)
      .replace(new RegExp(`\\b(${SEQ}|\\d+) (million|billion) and a half\\b`, "g"), (_, n, u) => `${swap(n, 0.5)} ${u}`)
      .replace(new RegExp(`\\b(${SEQ}) ?(${UNIT}|${PERCENT})`, "g"), (_, n, u) => `${swap(n)} ${u}`)
      .replace(new RegExp(`(\\byield\\w*(?: (?:is|of|above|over|below|under|at least|at most|less than|more than|greater than))* )(${SEQ})`, "g"), (_, lead, n) => `${lead}${swap(n)}`)
      .replace(/(\d) %/g, "$1%")
  );
}

export type Relative = { key: "maxPrice" | "minPrice" | "minYield" | "maxYield"; value?: number };

const UP = "raise|increase|up|extend|stretch|expand|bump|lift|push";
const DOWN = "lower|reduce|cut|decrease|drop|trim|shrink";
const LIMIT = "(?:(?:my|the|our) )?(?:(minimum|min|maximum|max|lowest|highest|upper|lower) )?(budget|price(?: (?:limit|range|cap|ceiling))?|limit|ceiling|spend|yield)";
const BY = new RegExp(`\\b(${UP}|${DOWN}) ${LIMIT} (?:up |down )?by (?:about |around )?[€£$]?(\\d+(?:\\.\\d+)?) ?(%|points?\\b|million\\b|billion\\b|bn\\b|mn\\b|m\\b)`);
const TIMES = new RegExp(`\\b(double|halve|triple) ${LIMIT}`);

/**
 * "Raise my budget by 20%", "lower the maximum price by 10 million", "double my
 * budget": the new bound, worked out from the one in the current search.
 * `value` is missing when the search has no such bound to change. Expects normalised text.
 */
export function relativeChange(t: string, prev: Filters): Relative | null {
  const by = t.match(BY);
  const times = by ? null : t.match(TIMES);
  const m = by ?? times;
  if (!m) return null;
  const [, verb, which = "", what] = m;
  const high = /^(max|highest|upper)/.test(which);
  const low = /^(min|lowest|lower)/.test(which);
  const key: Relative["key"] = what === "yield" ? (high ? "maxYield" : "minYield") : low ? "minPrice" : "maxPrice";
  const was = prev[key];
  if (was == null) return { key };
  const round = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  if (times) return { key, value: round(was * (verb === "double" ? 2 : verb === "triple" ? 3 : 0.5)) };
  const sign = new RegExp(`^(${UP})$`).test(verb) ? 1 : -1;
  const n = Number(m[4]);
  // A yield moves in percentage points: "lower the yield by 0.5%" turns 6% into 5.5%.
  if (what === "yield") return { key, value: round(was + sign * n) };
  if (m[5] === "%") return { key, value: round(was * (1 + (sign * n) / 100)) };
  return { key, value: round(was + sign * n * (/^b/.test(m[5]) ? 1000 : 1)) };
}
