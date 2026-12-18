import path from "node:path";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Unit and conversation tests for the assistant. They run the real assistant
// code on the real listings, with cookies mocked and the AI either off or
// scripted, so they cost no AI quota. `npm run test:live` runs the separate
// live-AI checks (uses the Claude key in .env.local).
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
      "server-only": path.resolve(__dirname, "tests/stubs/empty.ts"),
    },
  },
  test: {
    environment: "node",
    setupFiles: mode === "live" ? ["tests/live/setup.ts"] : ["tests/setup.ts"],
    include: mode === "live" ? ["tests/live/**/*.test.ts"] : ["tests/**/*.test.ts"],
    exclude: mode === "live" ? [] : ["tests/live/**"],
    env: mode === "live" ? loadEnv("", process.cwd(), "") : {},
    testTimeout: mode === "live" ? 60_000 : 10_000,
  },
}));
