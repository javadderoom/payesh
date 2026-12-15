# Payesh project rules

## Testing
- Every new UI page or component ships with a UI test (Testing Library on jsdom) in the same change; run `npm run test:ui`.
- A change is done only after `npm test`, `npm run typecheck` and `npm run build` pass.

## Localization
- The UI is RTL Persian; English text, identifiers and digits always render LTR (fields, placeholders, inline values).
