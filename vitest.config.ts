import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { ArchVitestReporter } from "./tests/helpers/arch-vitest-reporter.js";

export default defineConfig({
  resolve: {
    alias: {
      "@meteosport/shared": fileURLToPath(
        new URL("./shared/src", import.meta.url),
      ),
      "virtual:pwa-register": fileURLToPath(
        new URL("./tests/setup/virtual-pwa-register.stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    globals: true,
    passWithNoTests: true,
    reporters: ["default", new ArchVitestReporter()],
    coverage: {
      provider: "v8",
      reportsDirectory: "./reports/coverage-unit",
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit-node",
          environment: "node",
          include: [
            "shared/tests/tests-unitaires/**/*.test.ts",
            "server/tests/tests-unitaires/**/*.test.ts",
            "web/tests/tests-unitaires/**/*.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "components-web",
          environment: "jsdom",
          setupFiles: ["./tests/setup/composants-web.setup.ts"],
          include: ["web/tests/tests-composants/**/*.test.tsx"],
        },
      },
    ],
  },
});
