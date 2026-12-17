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
};

export type AssistantResponse = {
  reply: string;
  /** Where to take the user: the filtered portal or the compare page. */
  href?: string;
  /** Results behind `href` (portal only). */
  count?: number;
  /** "ai" when the language model answered, "fallback" for the built-in parser, "app" for fixed replies (calls, greetings). */
  source: "ai" | "fallback" | "app";
  /** true = show the link but don't navigate (answers about the shortlist or the open property). */
  stay?: boolean;
  /** Offer to send a call or viewing request (shown with a "Send request" button). */
  proposal?: RequestProposal;
  /** The filters behind this answer (a portal query string), so the next message builds on them. */
  query?: string;
  /** What this answer did: shown results or opened the compare view. */
  action?: "search" | "compare";
  /** The conversation state after this answer; the window sends it back with the next message. */
  state?: ConversationState;
  /** The investor said yes: the window sends the offered request now, as if Send were pressed. */
  autoSend?: boolean;
};
