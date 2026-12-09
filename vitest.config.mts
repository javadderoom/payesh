import path from "node:path";
import { defineConfig } from "vitest/config";

for (const file of [".env.test", ".env"]) {
  try {
    process.loadEnvFile?.(file);
    break;
  } catch {
    // .env files may not exist in CI
  }
}

const databaseName = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).pathname.replace(/^\//, "")
  : "";
if (!databaseName.endsWith("_test")) {
  throw new Error(
    `Tests require a dedicated database ending in "_test" (got "${databaseName || "none"}"). ` +
      "Copy .env.test.example to .env.test and run `npm run test:db:setup`."
  );
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // All suites share one PostgreSQL database; run files serially so a
    // suite that flips the current academic year cannot race another.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
