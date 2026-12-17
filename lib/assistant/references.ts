import type { Listing } from "@/lib/filters";
import { activeList, type ConversationState } from "./state";

// Resolving "the first two", "the second one", "it", "those", "both" and
// deal names to listing ids, using the conversation state. This is the one
// place that knows how investors point at deals; it does not decide what to
// do with them (that is interpret.ts).

export type Reference =
  /** 1-based positions in the active list; negative counts from the end (-1 = last). */
  | { kind: "positions"; positions: number[] }
  /** The whole active list: "these", "those", "them", "which one", "both". */
  | { kind: "set"; max?: number }
  /** The deal in focus: "it", "this one", "that property". */
  | { kind: "focus" }
  /** Deals named in the message. */
  | { kind: "named"; ids: string[] };

const ORDINALS: Record<string, number> = {
  first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, fifth: 5, "5th": 5,
  sixth: 6, "6th": 6, seventh: 7, "7th": 7, eighth: 8, "8th": 8, ninth: 9, "9th": 9, tenth: 10, "10th": 10,
};
const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };
const ORDINAL = Object.keys(ORDINALS).join("|");

/** Finds how the message points at deals, if it does. Names are matched against `candidates` only. */
export function findReference(message: string, candidates: Listing[] = []): Reference | null {
  const t = ` ${message.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ")} `;

  // "the first two", "the last 3", "top two of these"
  const run = t.match(/\b(first|last) (two|three|four|five|six|\d)\b/);
  if (run) {
    const n = NUMBERS[run[2]] ?? Number(run[2]);
    const positions = Array.from({ length: n }, (_, i) => (run[1] === "first" ? i + 1 : -(n - i)));
    return { kind: "positions", positions };
  }
  // "the second one", "the first and third", "number 2", "#3", "the last one"
  const single = [...t.matchAll(new RegExp(`\\b(${ORDINAL}|last)\\b(?! (?:time|week|month|year|quarter))`, "g"))].map((m) => (m[1] === "last" ? -1 : ORDINALS[m[1]]));
  const numbered = [...t.matchAll(/(?:\bnumber |#)(\d{1,2})\b/g)].map((m) => Number(m[1]));
  const positions = [...new Set([...single, ...numbered])];
  if (positions.length) return { kind: "positions", positions };

  // Deals named in the message (only among the deals in play, so a common word can't match the whole catalogue).
  const named = candidates.flatMap((l) => {
    if (l.locked) return [];
    const name = l.property.name.toLowerCase();
    const first = name.split(/\s+/)[0];
    return t.includes(` ${name}`) || (first.length >= 5 && new RegExp(`\\b${first.replace(/[^a-z0-9-]/g, "")}\\b`).test(t)) ? [l.property.id] : [];
  });
  if (named.length) return { kind: "named", ids: [...new Set(named)] };

  if (/\bboth\b|\b(either|neither) (one|of them)\b/.test(t)) return { kind: "set", max: 2 };
  if (/\b(these|those|them|they|all of them|each of them|the results|which one|which of)\b/.test(t)) return { kind: "set" };
  if (/\b(it|its|this one|that one|this (property|deal|asset|building|one)|that (property|deal|asset|building)|the (property|deal|asset))\b/.test(t)) return { kind: "focus" };
  return null;
}

export type Resolved = {
  ids: string[];
  /** Why nothing (or less than asked) was found, in the investor's terms. */
  problem?: "no-list" | "out-of-range" | "no-focus";
  /** How many deals the list has (for "there are only 3 deals in your results"). */
  listSize: number;
};

/** Turns a reference into ids, using the active list (results or compare view) and the focus. */
export function resolveReference(ref: Reference, s: ConversationState): Resolved {
  const list = activeList(s);
  if (ref.kind === "named") return { ids: ref.ids, listSize: list.length };
  if (ref.kind === "focus") return s.focusId ? { ids: [s.focusId], listSize: list.length } : { ids: [], problem: "no-focus", listSize: list.length };
  if (!list.length) return { ids: [], problem: "no-list", listSize: 0 };
  if (ref.kind === "set") return { ids: list.slice(0, ref.max ?? list.length), listSize: list.length };
  const ids = ref.positions.map((p) => list[p > 0 ? p - 1 : list.length + p]).filter((x): x is string => !!x);
  const missing = ids.length < ref.positions.length;
  return { ids: [...new Set(ids)], problem: missing ? "out-of-range" : undefined, listSize: list.length };
}
