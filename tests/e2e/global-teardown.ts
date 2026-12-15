import { execFileSync } from "node:child_process";

/** Removes the E2E fixtures after the run, even when tests failed. */
export default function globalTeardown() {
  execFileSync("npx", ["tsx", "tests/e2e/fixtures.ts", "teardown"], {
    stdio: "inherit",
    shell: true,
  });
}
