import { FILTER_CURRENCIES, listingId, parseFilters, SORTS, toQuery, applyFilters, type FilterDefaults, type Listing, type SortId } from "@/lib/filters";
import { isTimeZone } from "@/lib/time";
import type { Currency } from "@/lib/types";

// The conversation's working memory. The chat window keeps it between messages
// and sends it back with each one; the server never trusts it: every field is
// re-checked here against what this user may see before it is used.
//
// It is one plain object passed from step to step (interpret → execute →
// respond), so each step could later become a node in a graph (LangGraph-style)
// without changing what it holds.

/** What the investor is looking at: the results list, or the compare view. */
export type View = "results" | "compare";

export type LastAction = "search" | "compare" | "explain" | "contact" | "save" | "unsave" | "confirm" | "cancel" | "other";

/** A call or viewing request being put together over several messages. */
export type ContactDetails = {
  topic: "call" | "viewing";
  propertyId?: string;
  /** "today", "tomorrow", "Monday", "22 Dec": as the investor said it. */
  day?: string;
  /** The same day as a date (YYYY-MM-DD), worked out in the investor's time zone (London if not given). */
  date?: string;
  dayPart?: "morning" | "afternoon" | "evening";
  /** 24-hour "15:00". */
  time?: string;
  /** IANA zone from lib/time's list, e.g. "Asia/Dubai". */
  tz?: string;
};

/**
 * `asked`: the assistant's last message asked for the go-ahead. Only then does
 * a "yes" carry it out; after anything else in between, it is asked again.
 */
export type Pending = { kind: "contact"; details: ContactDetails; asked?: boolean };

/** Deals waiting to be added to (or taken off) the favourites. */
export type PendingFavourites = { action: "save" | "unsave"; ids: string[]; asked?: boolean };

/** A question the assistant asked ("which would you like first?"), answered by "the first one", "yes"... */
export type Question = { options: string[]; about: string };

export type ConversationState = {
  v: 1;
  /** The active search, as a portal query string. */
  filters: string;
  /** Every deal in the active results, in the order the portal shows them (off-market ones included). */
  shownIds: string[];
  /** Deals in the compare view, in order. */
  comparedIds: string[];
  view: View;
  /** The deal "it" refers to. */
  focusId?: string;
  lastAction?: LastAction;
  /** Something waiting for the investor's "yes". */
  pending?: Pending;
  favourites?: PendingFavourites;
  question?: Question;
  /** Earlier searches (portal query strings), newest first, for "go back to my previous search". */
  searches: string[];
  /** Preferences said in passing ("in euros", "cheapest first") that carry to the next new search. */
  prefs: { ccy?: Currency; sort?: SortId };
};

export const EMPTY_STATE: ConversationState = { v: 1, filters: "", shownIds: [], comparedIds: [], view: "results", searches: [], prefs: {} };

const MAX_SHOWN = 40;
const MAX_SEARCHES = 5;
const DAY_PARTS = ["morning", "afternoon", "evening"] as const;
const ACTIONS: LastAction[] = ["search", "compare", "explain", "contact", "save", "unsave", "confirm", "cancel", "other"];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : undefined);

/** The ids in these results, in display order. */
export function resultIds(results: Listing[]) {
  return results.slice(0, MAX_SHOWN).map(listingId);
}

/** Remembers `left` as the newest earlier search, when moving on to `next`. */
export function withSearch(searches: string[], left: string, next: string) {
  return left && left !== next ? [left, ...searches.filter((s) => s !== left)].slice(0, MAX_SEARCHES) : searches;
}

/**
 * Rebuilds the state from what the browser sent, keeping only what is valid
 * for this user: deal ids they can see (an off-market deal only as itself,
 * never its details), known time zones, well-formed dates and times.
 * `current` is the portal's address when the investor is on it: if they
 * changed the filters by hand, the results they see win over the stored ones.
 */
export function sanitizeState(raw: unknown, listings: Listing[], d: FilterDefaults, current = ""): ConversationState {
  const s = obj(raw);
  const known = new Set(listings.map(listingId));
  const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && known.has(x)))].slice(0, MAX_SHOWN) : []);
  const id = (v: unknown) => (typeof v === "string" && known.has(v) ? v : undefined);
  const norm = (q: string) => toQuery(parseFilters(new URLSearchParams(q.replace(/^\?/, "")), d), d);

  let filters = norm(str(s.filters, 600) ?? "");
  let shownIds = ids(s.shownIds);
  let lastAction = ACTIONS.includes(s.lastAction as LastAction) ? (s.lastAction as LastAction) : undefined;
  let view: View = s.view === "compare" ? "compare" : "results";
  let searches = Array.isArray(s.searches) ? [...new Set(s.searches.map((q) => norm(str(q, 600) ?? "")).filter(Boolean))].slice(0, MAX_SEARCHES) : [];
  const cur = norm(current);
  if (current && cur !== filters) {
    // The investor moved on in the portal: what it shows now is the list.
    searches = withSearch(searches, filters, cur);
    filters = cur;
    shownIds = resultIds(applyFilters(listings, parseFilters(new URLSearchParams(cur), d)));
    // Only a state that existed can be out of date; a window without one keeps its own lastAction.
    if (raw) {
      lastAction = "search";
      view = "results";
    }
  } else if (filters && !shownIds.length) {
    shownIds = resultIds(applyFilters(listings, parseFilters(new URLSearchParams(filters), d)));
  }

  const p = obj(s.prefs);
  const prefs: ConversationState["prefs"] = {
    ...(FILTER_CURRENCIES.includes(p.ccy as Currency) ? { ccy: p.ccy as Currency } : {}),
    ...(SORTS.some((x) => x.id === p.sort) ? { sort: p.sort as SortId } : {}),
  };

  return {
    v: 1,
    filters,
    shownIds,
    comparedIds: ids(s.comparedIds),
    view,
    focusId: id(s.focusId),
    lastAction,
    pending: sanitizePending(s.pending, id),
    favourites: sanitizeFavourites(s.favourites, ids),
    question: sanitizeQuestion(s.question),
    searches,
    prefs,
  };
}

function sanitizeFavourites(raw: unknown, ids: (v: unknown) => string[]): PendingFavourites | undefined {
  const p = obj(raw);
  const list = ids(p.ids);
  if ((p.action !== "save" && p.action !== "unsave") || !list.length) return undefined;
  return { action: p.action, ids: list, ...(p.asked === true ? { asked: true } : {}) };
}

function sanitizeQuestion(raw: unknown): Question | undefined {
  const q = obj(raw);
  const options = (Array.isArray(q.options) ? q.options : []).flatMap((o) => str(o, 80)?.trim() || []).slice(0, 3);
  return options.length ? { options, about: str(q.about, 200) ?? "" } : undefined;
}

function sanitizePending(raw: unknown, id: (v: unknown) => string | undefined): Pending | undefined {
  const p = obj(raw);
  if (p.kind !== "contact") return undefined;
  const c = obj(p.details);
  const topic = c.topic === "viewing" ? "viewing" : "call";
  const day = str(c.day, 24);
  return {
    kind: "contact",
    ...(p.asked === true ? { asked: true } : {}),
    details: {
      topic,
      propertyId: id(c.propertyId),
      day: day && /^[\w ]+$/.test(day) ? day : undefined,
      date: typeof c.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : undefined,
      dayPart: DAY_PARTS.includes(c.dayPart as (typeof DAY_PARTS)[number]) ? (c.dayPart as ContactDetails["dayPart"]) : undefined,
      time: typeof c.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.time) ? c.time : undefined,
      tz: typeof c.tz === "string" && isTimeZone(c.tz) ? c.tz : undefined,
    },
  };
}

/** The list "the first one", "those" and "both" refer to: what the investor is looking at. */
export function activeList(s: ConversationState) {
  return s.view === "compare" && s.comparedIds.length ? s.comparedIds : s.shownIds;
}

/** A stable text form of the state, for the answer cache. */
export function stateKey(s: ConversationState) {
  return JSON.stringify([s.filters, s.shownIds, s.comparedIds, s.view, s.focusId ?? "", s.lastAction ?? "", s.pending ?? null, s.favourites ?? null, s.question ?? null, s.searches, s.prefs]);
}
