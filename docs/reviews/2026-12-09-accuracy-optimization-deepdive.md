# Payesh — Accuracy & Optimization Deep Dive

**Date:** 2026-12-09
**Commit reviewed:** `ff757da`
**Scope:** `src/` (core, registry, modules), `tests/`, build and deployment config.

**Verified in this environment:** `tsc --noEmit` ✓ · 44/44 tests across 11 files ✓ (6.8s, live Postgres) · production build ✓ (routes: only `/` and `/_not-found`). The Docker image itself was not built.

---

## Remediation status (branch `fix/2026-12-09-review`)

After remediation: 53/53 tests on `payesh_test`, `npm run typecheck` and `npm run build` pass. `/api/health` returned `200 {"status":"ok"}` on a production `next start`, and `/` was smoke-checked at 375/768/1280 widths (RTL, responsive 1/2/3-column grid, no horizontal overflow, local Vazirmatn fonts loaded).

| Item | Status | Note |
|---|---|---|
| H1 `/api/health` | **Fixed** | Route exists and answers 200. The Docker image build is blocked in this environment by a Docker Hub `403`, so the container healthcheck itself was not re-run here. |
| H2 session cookie | **Fixed** | Cookie uses the 12 h absolute lifetime; the 2 h idle window stays enforced by `sessions.idle_expires_at` and slides on touch. |
| H3 org-unit archive | **Fixed** | Archiving is blocked in one transaction while active assignments or current-year needs exist. |
| M1 pagination | **Fixed** | Every dataset declares unique tiebreakers that are always appended to `ORDER BY`. |
| M2 audit immutability | **Fixed** | `BEFORE UPDATE OR DELETE` trigger on `audit_logs`; `withAudit` appends the audit row in the same transaction as the mutation. |
| M3 lockout counter | **Fixed** | The failed-attempt counter restarts at 1 after an expired lock. |
| M4 test database | **Fixed** | The suite runs against `payesh_test` via `.env.test` and `npm run test:db:setup`. |
| M5 CSP | **Fixed** | Per-request nonce with `strict-dynamic`; no `unsafe-inline` for production scripts. |
| L timing on reset | **Fixed** | Unknown users burn the same dummy Argon2 verify as login. |
| L self-lockout | **Fixed** | Removing the last `admin:manage_users_roles` holder is refused. |
| L rate-limit off-by-one | **No change** | The contract is N attempts allowed, then blocked; the account lock triggers earlier by design, and the Nth failure must be processed to set the lock. The existing test asserts this, so it stays. |
| L pageSize contract | **Fixed** | One `REPORT_MAX_PAGE_SIZE` shared by the schema and the engine. |
| L seed conflict | **Fixed** | Current-year seeding clears the flag first and upserts on conflict. |
| L UTC "today" | **Fixed** | `todayInTehran()` is used for Jalali defaults and export filenames. |
| L noisy provenance | **Fixed** | `markManualOverrides` only records fields present in the caller's input. |
| L constant drift | **Fixed** | Role types and dataset keys come from one shared module each. |
| L layering inversion | **Fixed** | `SourceMeta` moved to the shared schema module. |
| Opt: load balance | **Fixed** | Assignments are pre-aggregated once per person-year; the report defaults to a year. |
| Opt: discipline join | **Fixed** | Stored generated `discipline_key` columns on both tables. |
| Opt: auth cleanup indexes | **Fixed** | Indexes on the expiry columns plus `npm run auth:cleanup`. |
| Opt: cleanup scheduling | **Host step** | Schedule the cleanup daily with host cron or an OpenBot routine. |
| Opt: build cache | **Fixed** | BuildKit cache mounts; Agentation is a development-only dynamic import. |
| Opt: `pg_trgm` | **Deferred** | Trigger: `personnel` or `org_units` passing ~10k rows; then add GIN trigram indexes in a migration. |
| Opt: keyset pagination | **Deferred** | Trigger: measured deep-OFFSET latency in real use. |
| DB: `saved_reports` GIN | **Deferred** | Trigger: a slow visibility query or real growth of `saved_reports`. |
| Deploy: migrations in compose | **Open** | Run `drizzle-kit migrate` before startup, or add a one-shot migrate service. |
| Lint/format scripts | **Open** | The gate is typecheck + vitest; ESLint can come with the UI. |
| Code shape: personnel split | **Fixed** | `personnel-service`, `yearly-profile-service`, `assignment-service` behind `index.ts`. |
| Routes/UI gap | **Open** | Next milestone: module pages and forms on top of the services. |

---

## 1. Accuracy / correctness

### High

**H1. Docker HEALTHCHECK targets a route that doesn't exist.**
`Dockerfile:32-33` fetches `http://127.0.0.1:3000/api/health`; `proxy.ts:15` even whitelists it, but there is no API route in `src/app` (the build output confirms only `/` and `/_not-found`). The web container will report **unhealthy forever**.
→ Add `src/app/api/health/route.ts` returning 200 (also useful for uptime checks), or drop the healthcheck.

**H2. The sliding idle timeout is only half implemented.**
`sessions.idle_expires_at` is slid forward in the DB (`session.ts:124-133`), but the browser cookie is written once with `maxAge = 2h` (`session.ts:23-31`) and **nothing re-issues it** (grep: `getSessionCookieOptions` is defined and never called). An active user is logged out by the browser after 2h regardless of activity, which contradicts the "2h sliding idle" requirement.
→ Re-set the cookie whenever a session is touched, or issue it as a session cookie / 12h absolute and let the DB enforce idle expiry.

**H3. Archiving an org unit silently hides its assigned hours from balances.**
Personnel soft-delete is blocked while active assignments exist (`personnel/service.ts:966-981`), but org-unit soft-delete has no such guard (`org-units/service.ts:458-493`). The balance datasets filter out assignments whose unit is deleted (`datasets.ts:279-283, 366, 381-382, 495-498`), so those hours vanish from `school_staffing_balance` and `personnel_load_balance` while the assignments remain `active`.
→ Block (or require explicit confirmation) when the unit has active assignments/needs, end them transactionally, or keep deleted units visible in historical balances.

### Medium

**M1. Non-deterministic pagination.**
A grouped query with no `orderBy` gets **no ORDER BY at all** (`query-engine.ts:428-434`), and even default ordering (e.g. `balance_hours`) has ties. With LIMIT/OFFSET, rows can repeat or disappear across pages.
→ Always append a unique tiebreaker (PK or all grouped columns) to ORDER BY.

**M2. The audit log is append-only by convention, not by construction.**
`audit_logs` (`auth.ts:135-156`) has no trigger or revoked privileges preventing UPDATE/DELETE, and the app role owns the table. The spec requires non-alterable logs.
→ Revoke UPDATE/DELETE from the app role and/or add a `BEFORE UPDATE OR DELETE` trigger that raises.

**M3. Account lockout re-arms after expiry with a single failure.**
`failed_login_attempts` stays ≥ 5 when the lock expires, so the next failed attempt locks the account again immediately (`auth-service.ts:130-137, 181-190`).
→ Reset the counter once `locked_until` has passed, or derive the lock from a time window.

**M4. Tests run against the development database.**
`vitest.config.mts` loads `.env`, so `npm test` hits the same DB as dev. The suites are careful (tracked IDs + `afterAll` cleanup, e.g. `personnel.test.ts:150-176`), but a crashed run leaves residue, and any future truncate-style setup would wipe dev data.
→ Point tests at a dedicated database/schema (e.g. `payesh_test`).

**M5. CSP still allows inline scripts and styles in production.**
`next.config.ts:5-17`. Next.js supports nonce-based CSP through the proxy; tightening it closes a real XSS mitigation gap.

### Low

- **Timing side-channel on password reset:** unknown users return before any Argon2 work (`auth-service.ts:249-268`), while login deliberately burns a dummy hash (`auth-service.ts:91-96`). Add the same dummy verify.
- **Self-lockout:** `updateUserRoles` can strip your own last admin role (`admin/service.ts:266-317`); `saveRole` only protects `super_admin` from losing `admin:manage_users_roles` (`admin/service.ts:463-470`), so the last admin can still be stripped.
- **Rate-limit vs lockout off-by-one:** `allowed = count <= maxAttempts` (`rate-limit.ts:78`) reports the 5th failure as allowed while the lock triggers at 5 (`auth-service.ts:31-35`).
- **pageSize contract mismatch:** the schema accepts up to 10,000 (`query-engine.ts:102-103`) but execution silently clamps to 500 (`query-engine.ts:488-491`) — saved reports can store specs that never return what was saved.
- **Seed conflict edge:** `onConflictDoNothing({ target: code })` won't swallow a partial-unique-index violation; if another year is current, seeding `1405-1406` with `isCurrent: true` throws (`seed-defaults.ts:163-170`, `catalogs.ts:28-32`).
- **"Today" is UTC:** export filenames use the UTC calendar date (`excel-export.ts:99` via `jalali.ts:9-21`), one day off from Iran local time between 00:00–03:30.
- **Noisy provenance:** `markManualOverrides` records Zod-defaulted fields (e.g. `isActive`) as manual edits on create (`personnel/service.ts:629-635`, `org-units/service.ts:233-235`).
- **Constant drift:** role types duplicated in `personnel/validators.ts:4-12`, `org-units/validators.ts:4-12`, `catalogs/service.ts:21-29`; dataset keys duplicated in `datasets.ts:5-10`, `query-engine.ts:90-96`, `saved-reports.ts:33-39`.
- **Layering inversion:** `SourceMeta` lives in the org-units schema but is imported by ingestion contracts (`org-units.ts:19-23`, `ingestion/contracts.ts:1`).

---

## 2. Optimization

### Report engine (biggest wins)

1. **`personnel_load_balance` runs correlated subqueries per person-year.** It does `personnel CROSS JOIN academic_years` and groups by person columns (`datasets.ts:438-510`); the `string_agg` over qualified disciplines (`461-466`) executes for every (person × year) row before grouping. At 5,000 staff × 5 years that's 25k executions.
   → LEFT JOIN a derived table pre-aggregated by `personnel_id`, and default the report to the current academic year (or require a year filter).
2. **Leading-wildcard ILIKE can't use the btree name indexes** (`personnel/service.ts:410-429`, `org-units/service.ts:139-150`). If data grows, enable `pg_trgm` and add GIN trigram indexes.
3. **`school_staffing_balance` joins on `COALESCE(discipline, '000…')`** (`datasets.ts:389-390`) — non-sargable expression joins. Fine at regional scale; a normalized sentinel column would let the planner hash on plain columns.
4. Deep OFFSET pagination degrades at high page numbers; keyset pagination is a later win.
5. **Already good:** `COUNT(*) OVER()` avoids a second count query; the fallback count only runs for an empty page with offset > 0; identifiers and aliases are allowlisted.

### Database

- Add indexes for auth cleanup: `sessions(idle_expires_at)`, `sessions(absolute_expires_at)`, `otp_codes(expires_at)`, `rate_limit_buckets(window_expires_at)` — `cleanupExpiredAuthArtifacts` (`session.ts:176-216`) currently seq-scans.
- GIN on `saved_reports.shared_role_keys` for the `&&` visibility check (`saved-reports.ts:55-64`) — small table, low priority.
- `audit_logs` filtered by `action` alone has no index (`auth.ts:151-155`) — acceptable.
- Otherwise the schema indexes are deliberate and strong: partial unique indexes, FK indexes, GIN on arrays.

### Auth hot path

- `validateAndTouchSession` is a single query per request — good. Argon2id at 64 MiB / t=3 is appropriately strong; keep it.
- Login performs two advisory rate-limit reads before any work (`auth-service.ts:59-77`) — acceptable, could be collapsed.
- **Cleanup is never scheduled:** nothing in the repo calls `cleanupExpiredAuthArtifacts` periodically. It needs a cron job or scheduled task.

### Build & deploy

- `Dockerfile:6-14` has no BuildKit cache mounts for npm or Next's cache — every rebuild redoes dependency install and compilation.
- No migration step in `compose.yaml`; `drizzle-kit migrate` must be run manually before startup.
- `Agentation` is a static import in the root layout (`layout.tsx:2,20`). `NODE_ENV` dead-branch elimination likely removes it from prod, but a dynamic import inside the dev branch guarantees it.
- No lint/format scripts or ESLint in `package.json` — only typecheck + vitest gate quality.

### Code shape

- `personnel/service.ts` is 1,514 lines mixing personnel, yearly profiles, and assignments; splitting by domain would match the module's own structure.
- The audit + transaction pattern is repeated in every service; a small helper would remove boilerplate and keep audit appends consistent.
- 44 integration tests are a strong baseline; the real gap is routes/UI (none exist yet) and E2E.

---

## 3. What's solid (don't regress)

- **SQL injection:** values always parameterized through Drizzle `sql` templates; identifiers only from the static registry; aliases regex-validated before `sql.raw`; `in` lists capped at 200 (`query-engine.ts:138-455`).
- **Allowlisted projection** prevents mass assignment (`projection.ts`).
- **Partial unique indexes** correctly allow key reuse after soft delete (tested).
- **Concurrency:** atomic rate limiting, atomic OTP-attempt claiming, constant-time OTP verification, hashed session tokens.
- **Audit coverage** of writes *and* sensitive reads; two-way balance logic handles unmet deficits and undeclared surpluses (tested).
- **Excel export** neutralizes formula injection while preserving real numbers and RTL layout.
- Typecheck, 44/44 tests, and the production build all pass.

---

## Priority order

| # | Item | Effort |
|---|------|--------|
| 1 | H1: add `/api/health` | 5 min |
| 2 | H2: refresh session cookie on touch | ~1h |
| 3 | H3: guard org-unit archive with active assignments | ~1h |
| 4 | M1: deterministic ORDER BY tiebreaker | ~30 min |
| 5 | M2: audit-log immutability (revoke/trigger) | ~1h |
| 6 | M3: reset lockout counter after expiry | ~15 min |
| 7 | M4: separate test database | ~1h |
| 8 | Report engine pre-aggregation + year default | ~half day |
| 9 | `pg_trgm` indexes when data grows | later |
| 10 | CSP nonce, cleanup indexes, Docker cache mounts | later |
