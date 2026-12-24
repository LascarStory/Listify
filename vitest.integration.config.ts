import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Tests that run the server code against a real PostgreSQL database. */
export default defineConfig({
  resolve: {
    alias: { "@": local("./src"), "server-only": local("./tests/integration/server-only.ts") },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    // One database, so one file at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? "postgres://listify:listify@localhost:5432/listify_test",
      BETTER_AUTH_SECRET: "integration-test-secret-not-for-production-01",
    },
  },
});
