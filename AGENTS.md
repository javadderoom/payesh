# Payesh project rules

## Testing
- Every new UI page or component ships with a UI test (Testing Library on jsdom) in the same change; run `npm run test:ui`.
- A change is done only after `npm test`, `npm run typecheck` and `npm run build` pass.

## Localization
- The UI is RTL Persian; English text, identifiers and digits always render LTR (fields, placeholders, inline values).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
