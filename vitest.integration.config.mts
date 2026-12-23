import { defineConfig } from "vitest/config";
import path from "node:path";

// Tests that talk to a real PostgreSQL database (set TEST_DATABASE_URL to a throw-away one). They create and remove their own rows.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/unit/stubs/server-only.ts"),
    },
  },
  test: { include: ["tests/integration/**/*.test.ts"], environment: "node", testTimeout: 30000, hookTimeout: 60000, fileParallelism: false },
});
