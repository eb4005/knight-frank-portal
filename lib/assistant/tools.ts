import type { Filters } from "@/lib/filters";
import type { ContactDetails } from "./state";

// Everything the assistant can do, as typed "tool calls". The interpreter
// (AI or built-in rules) picks one; the executor runs it with the portal's own
// business logic; the responder writes the reply. In P2 these become native
// AI tool definitions with the same names and arguments.

export type ToolCall =
  /** Find deals: updates the portal. `byMandate`: picked from the saved mandate. */
  | { tool: "search"; filters: Filters; byMandate?: boolean; keywordOnly?: boolean; adjustments?: string[] }
  /** Open the compare view: either deals already in play (`ids`) or the top results of `filters`. */
  | { tool: "compare"; ids?: string[]; filters?: Filters; adjustments?: string[] }
  /** Answer a question about specific deals (results, focus, favourites or the open page). */
  | { tool: "explain"; ids: string[]; about: "results" | "saved" | "this" }
  /** Start or update a call/viewing request; nothing is sent until the investor confirms. */
  | {
      tool: "contact";
      details: Partial<ContactDetails>;
      /** Only adds details (a time, a day) to the request already being put together. */
      update?: boolean;
      question?: "status" | "who";
    }
  /** "Yes": send what is pending. */
  | { tool: "confirm" }
  /** "No": drop what is pending. */
  | { tool: "cancel" }
  /** Add deals to favourites (P1: resolved and explained; saving itself comes in P3). */
  | { tool: "save"; ids: string[] }
  /** The message pointed at deals that aren't there ("the second one" when one is shown). */
  | { tool: "unresolved"; problem: "no-list" | "out-of-range" | "no-focus"; listSize: number; asked: string }
  /** Several different requests in one message: ask which to do first. */
  | { tool: "clarify"; options: string[] }
  | { tool: "greet" }
  | { tool: "thanks" }
  /** Not about the listings. */
  | { tool: "other" };

export type ToolName = ToolCall["tool"];
