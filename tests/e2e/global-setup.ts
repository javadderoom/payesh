import { execFileSync } from "node:child_process";

/**
 * Seeds the E2E fixtures through tsx, because Playwright's loader does not
 * resolve the `@/` path alias used by the app modules.
 */
export default function globalSetup() {
  execFileSync("npx", ["tsx", "tests/e2e/fixtures.ts", "setup"], {
    stdio: "inherit",
    shell: true,
  });
}
