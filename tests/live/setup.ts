import { vi } from "vitest";

// Live checks: the real AI (Claude key from .env.local), everything else as in
// the offline tests. Run with `npm run test:live`; each case costs 1–2 AI requests.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/catalogue", () => ({ getCatalogue: async () => ({ added: [], overrides: {} }) }));
vi.mock("@/lib/signed-cookie", () => ({ readSigned: async () => null, writeSigned: async () => {} }));
