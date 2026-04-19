import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/**/index.ts"],
      thresholds: {
        lines: 85,
        branches: 80,
        functions: 85,
        statements: 85,
      },
    },
    testTimeout: 10_000,
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "#src": new URL("./src", import.meta.url).pathname,
    },
  },
});
