// Shapes shared by the assistant's server route and the chat panel in the browser.

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type AssistantRequest = {
  message: string;
  /** The portal's current query string ("region=europe&minYield=6"), so follow-ups refine it. */
  current: string;
  /** The last few turns, for follow-ups like "now only freehold". */
  history: ChatTurn[];
};

export type AssistantResponse = {
  reply: string;
  /** Where to take the user: the filtered portal or the compare page. */
  href?: string;
  /** Results behind `href` (portal only). */
  count?: number;
  /** "ai" when the language model answered, "fallback" for the built-in parser. */
  source: "ai" | "fallback";
};
