import path from "node:path";
import { defineConfig } from "vitest/config";

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env may not exist in CI
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
