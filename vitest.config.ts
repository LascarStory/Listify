import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      include: ["src/domain/**/*.ts", "src/trip/**/*.ts"],
      exclude: ["**/*.test.ts", "src/trip/fixtures.ts", "src/trip/snapshot.ts"],
      reporter: ["text"],
      thresholds: { branches: 95, functions: 95, lines: 95, statements: 95 },
    },
  },
});
