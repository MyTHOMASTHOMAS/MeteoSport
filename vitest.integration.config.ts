import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@meteosport/shared": fileURLToPath(
        new URL("./shared/src", import.meta.url),
      ),
    },
  },
  test: {
    name: "integration",
    globals: true,
    environment: "node",
    passWithNoTests: true,
    fileParallelism: false,
    include: ["server/tests/tests-integration/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reportsDirectory: "./reports/coverage-integration",
    },
  },
});
