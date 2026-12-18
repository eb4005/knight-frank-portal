import type { Filters } from "@/lib/filters";
import type { ContactDetails } from "./state";

// Everything the assistant can do, as typed "tool calls". The interpreter
// (AI or built-in rules) picks one; the executor runs it with the portal's own
// business logic; the responder writes the reply.

export type ToolCall =
  /** Find deals: updates the portal. `byMandate`: picked from the saved mandate. `analysis`: the investor asked for a view, not just a list. */
  | { tool: "search"; filters: Filters; byMandate?: boolean; keywordOnly?: boolean; adjustments?: string[]; analysis?: boolean }
  /** Open the compare view: either deals already in play (`ids`) or the top results of `filters`. */
  | { tool: "compare"; ids?: string[]; filters?: Filters; adjustments?: string[]; analysis?: boolean }
  /** Answer a question about specific deals (results, focus, favourites or the open page). `factsOnly`: the app's own figures answer it. */
  | { tool: "explain"; ids: string[]; about: "results" | "saved" | "this"; factsOnly?: boolean }
  /** Start or update a call/viewing request; nothing is sent until the investor confirms. */
  | {
      tool: "contact";
      details: Partial<ContactDetails>;
      /** Only adds details (a time, a day) to the request already being put together. */
      update?: boolean;
      question?: "status" | "who" | "cancel";
    }
  /** "Yes": carry out what is waiting. */
  | { tool: "confirm" }
  /** "No": drop what is waiting. */
  | { tool: "cancel" }
  /** Add deals to favourites, or take them off; done only after a "yes". */
  | { tool: "save" | "unsave"; ids: string[] }
  /** "Sign the NDA for me": never done here; the investor signs on the deal's page. */
  | { tool: "nda"; id?: string }
  /** The message pointed at something that isn't there ("the second one" when one is shown, "go back" with no earlier search). */
  | { tool: "unresolved"; problem: "no-list" | "out-of-range" | "no-focus" | "no-earlier"; listSize: number; asked: string }
  /** Several different requests, or an unclear one: ask which to do. */
  | { tool: "clarify"; options: string[] }
  | { tool: "greet" }
  | { tool: "thanks" }
  /** Not about the listings. */
  | { tool: "other" };

export type ToolName = ToolCall["tool"];
