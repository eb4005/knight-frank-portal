// Shapes shared by the assistant's server route and the chat panel in the browser.

import type { ConversationState } from "./state";

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type AssistantRequest = {
  message: string;
  /** The portal's current query string ("region=europe&minYield=6"), so follow-ups refine it. */
  current: string;
  /** The last few turns, for follow-ups like "now only freehold". */
  history: ChatTurn[];
  /** The investor's shortlist (kept in their browser), so "my saved deals" means something. */
  saved?: string[];
  /** The property page open in the browser, if any, for "this property" questions. */
  viewing?: string;
  /** What the previous answer did, so "I said 2" repeats it with the new number. */
  lastAction?: "search" | "compare";
  /** The conversation state from the previous answer (re-checked on the server; see state.ts). */
  state?: unknown;
};

/** A call or viewing request the assistant offers to send; the investor confirms it in the chat. */
export type RequestProposal = {
  topic: "call" | "viewing";
  /** Preferred time as the investor wrote it ("today at 14:50"); editable before sending. */
  when: string;
  propertyId?: string;
  propertyName?: string;
  advisorName: string;
  /** Set once a day and a time are known: the request goes to the meetings system as this slot. Without it, it is a callback request. */
  meeting?: { date: string; time: string; tz: string; label: string };
};

/** Deals to add to (or take off) the favourites, once the investor agrees. */
export type FavouriteProposal = { action: "save" | "unsave"; deals: { id: string; name: string }[] };

export type AssistantResponse = {
  reply: string;
  /** Where to take the user: the filtered portal or the compare page. */
  href?: string;
  /** Results behind `href` (portal only). */
  count?: number;
  /** "ai" when the language model answered, "fallback" for the built-in parser, "app" for replies the app writes itself from the data. */
  source: "ai" | "fallback" | "app";
  /** true = show the link but don't navigate (answers about the shortlist or the open property). */
  stay?: boolean;
  /** Offer to send a call or viewing request (shown with a "Send request" button). */
  proposal?: RequestProposal;
  /** Offer to change the favourites (shown with a confirm button). */
  favourites?: FavouriteProposal;
  /** The filters behind this answer (a portal query string), so the next message builds on them. */
  query?: string;
  /** What this answer did: shown results or opened the compare view. */
  action?: "search" | "compare";
  /** The conversation state after this answer; the window sends it back with the next message. */
  state?: ConversationState;
  /** The investor said yes: the window carries out the offer now, as if its button were pressed. */
  autoSend?: boolean;
  /** What `autoSend` carries out: a slot in the meetings system, a callback request, or a change to the favourites. */
  send?: { kind: "meeting" | "callback" | "favourites" };
};
