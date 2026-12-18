import { vi } from "vitest";
import { llm } from "./assistant/llm-mock";

// No cookies, no admin edits: every test starts from the published data.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/catalogue", () => ({ getCatalogue: async () => ({ added: [], overrides: {} }) }));
vi.mock("@/lib/signed-cookie", () => ({ readSigned: async () => null, writeSigned: async () => {} }));

// The AI is off unless a test scripts it (see llm-mock.ts). Nothing reaches Claude.
vi.mock("@/lib/assistant/llm", () => ({
  aiConfigured: () => llm.enabled,
  chat: (messages: { role: string; content: string }[], opts: { job: "fast" | "smart"; json?: boolean; health?: { failed?: string } }) => llm.handle(messages, opts),
  resetOutage: () => {},
}));
