# Payesh — Remediation Plan for the 2026-12-09 Review

**Source review:** `docs/reviews/2026-12-09-accuracy-optimization-deepdive.md` (commit `ff757da`)
**Goal:** close every High and Medium finding, then the worthwhile Low items, with a regression test per fix, and land the optimization items that pay off at regional scale.
**Gate for every phase:** `npm test` (dedicated test DB), `npm run typecheck`, `npm run build`.

> Line numbers below refer to `ff757da`; re-locate with grep before editing.

---

## Priority overview

| Phase | Items | Effort | Risk |
|---|---|---|---|
| 0 | Baseline, branch, test DB decision | 30 min | none |
| 1 | H1, H2, H3, M1, M3 (correctness quick wins) | ~4 h | low |
| 2 | M2, M4, M5 + auth/contract lows | ~1 day | medium |
| 3 | Report-engine and DB performance | ~1.5 days | medium |
| 4 | Code shape refactors | ~1 day | low (pure refactor) |
| 5 | Full verification and release notes | ~2 h | none |

Recommended commit order is the task order below; each task is one commit.

---

## Phase 0 — Baseline

- [x] `git switch -c fix/2026-12-09-review`
- [x] Start Postgres (`docker compose up -d db`), run `npm test`, `npm run typecheck`, `npm run build`; record the baseline (44/44 expected).
- [x] Decide the test database name (`payesh_test`) and add it in Phase 2, Task 7 before writing new integration tests.

**Acceptance:** a green baseline on the branch, so every later failure is attributable to a change.

---

## Phase 1 — Correctness quick wins

### Task 1 (H1) — Add `/api/health`

- **Files:** create `src/app/api/health/route.ts`; no change to `Dockerfile` or `proxy.ts` needed (both already reference the path).
- **Change:** `GET` returns `200 { status: "ok" }`. Keep it dependency-free (no DB) so Docker restarts are not triggered by a transient DB blip; the DB has its own `pg_isready` healthcheck.
- **Test:** route handler returns 200 and JSON body.
- **Acceptance:** `docker build` + `docker run` shows `healthy`; `curl /api/health` returns 200 through the proxy.

### Task 2 (H2) — Make the session cookie match the session model

- **Files:** `src/core/auth/session.ts` (`getSessionCookieOptions`, `validateAndTouchSession`), auth route handlers/actions that set the cookie.
- **Change:** the browser cookie must not expire before the DB session can. Set cookie `maxAge` to the 12 h absolute lifetime; the 2 h sliding idle window stays enforced by `sessions.idle_expires_at` in the DB. Add `refreshSessionCookie(response, token)` and call it from route handlers/actions whenever a session is touched, so active users get a rolling cookie too.
- **Test:** unit test cookie options (`maxAge === SESSION_ABSOLUTE_MS / 1000`); integration test that an active request slides `idleExpiresAt` and a cookie older than 2 h but younger than 12 h is rejected by the DB.
- **Acceptance:** an active user is never logged out by the browser at the 2 h mark; an idle user is rejected by the DB after 2 h.

### Task 3 (H3) — Guard org-unit archiving

- **Files:** `src/modules/org-units/service.ts` (`softDeleteOrgUnit`, lines 458-493).
- **Change:** run the archive in one transaction with `SELECT … FOR UPDATE` on the unit. Count active assignments and active staffing needs for it; if either is non-zero, throw `ConflictError` with the counts and a Persian message telling the user to end or transfer them first. No partial soft delete.
- **Test:** unit with an active assignment cannot be archived; after ending the assignment it can; needs-only case also blocked; the error leaves `deleted_at` null.
- **Acceptance:** archiving can no longer hide active hours from `school_staffing_balance` or `personnel_load_balance`.

### Task 4 (M1) — Deterministic pagination

- **Files:** `src/modules/reporting/query-engine.ts` (order block, lines 428-456), `src/modules/reporting/datasets.ts` (`ReportDatasetDef`).
- **Change:** add `tiebreakColumns: readonly string[]` to every dataset definition (`id` columns, and for balance datasets the year/unit/personnel/role/discipline columns). Always append tiebreakers to `ORDER BY`: the grouping columns in grouped queries, the PK in flat queries. De-duplicate against user-requested order fields.
- **Test:** tie-heavy fixture; fetch pages 1..n and assert the union equals the full result with no duplicate or missing row; grouped and flat queries.
- **Acceptance:** stable pagination for every dataset, with or without a user `orderBy`.

### Task 5 (M3) — Reset the lockout counter after expiry

- **Files:** `src/core/auth/auth-service.ts` (lines 124-179).
- **Change:** in the failed-attempt `UPDATE`, compute the next counter as `CASE WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1 ELSE failed_login_attempts + 1 END`, and set `locked_until` only when that next value reaches `MAX_FAILED_LOGINS`.
- **Test:** expire a lock (set `locked_until` in the past), one wrong password must not re-lock; five fresh failures do.
- **Acceptance:** lock expiry gives a clean slate without a successful login.

---

## Phase 2 — Security, integrity and contracts

### Task 6 (M2) — Audit log immutability by construction

- **Files:** `src/core/db/schema/auth.ts` (audit table), new Drizzle migration.
- **Change:** add a `BEFORE UPDATE OR DELETE ON audit_logs` trigger that raises an exception. Keep the `onDelete: "set null"` FK but document that deleting a user with audit history is intentionally blocked (users are soft-deleted anyway). Optional deployment hardening: a separate app role without UPDATE/DELETE on the table.
- **Test:** direct `UPDATE` and `DELETE` on an audit row both throw; inserting still works.
- **Acceptance:** the append-only guarantee no longer depends on application discipline.

### Task 7 (M4) — Dedicated test database

- **Files:** `vitest.config.mts`, `.env.test` (gitignored or committed with local defaults), `package.json`, maybe `scripts/test-db-setup.ts`.
- **Change:** load `.env.test` first, falling back to `.env`; add `test:db:setup` that creates `payesh_test` if missing and runs `drizzle-kit migrate` against it. Document it in the README/AGENTS notes.
- **Test:** a test asserts `current_database() === 'payesh_test'`; intentionally break a fixture and confirm dev data is untouched.
- **Acceptance:** `npm test` never touches the development database.

### Task 8 (M5) — Nonce-based CSP

- **Files:** `src/proxy.ts`, `next.config.ts`, `src/app/layout.tsx`.
- **Change:** generate a per-request nonce in the proxy, build the CSP header with `'nonce-…'` and `'strict-dynamic'` for scripts (keep `'unsafe-eval'` only in development), forward it as a request header, and read it where inline scripts are rendered.
- **Test:** header contains a fresh nonce per request; a page with an un-nonced inline script is blocked in the browser while the app still loads. Manual browser check at 375/768/1280 plus production build.
- **Acceptance:** no `'unsafe-inline'` for scripts in production CSP.

### Task 9 (Lows, auth) — Timing, self-lockout, off-by-one

- **Files:** `src/core/auth/auth-service.ts`, `src/core/auth/rate-limit.ts`, `src/modules/admin/service.ts`.
- **Change:** (a) burn a dummy Argon2 verify for unknown users on password reset, like login does; (b) refuse to remove the last `admin:manage_users_roles` holder, including self-edit; (c) align `allowed` in the rate limiter with the lock threshold (`count < maxAttempts`).
- **Test:** unknown-user reset takes comparable time (assert the dummy verify is called, not wall clock); last-admin removal throws; the Nth attempt is the one that locks.

### Task 10 (Lows, contracts and provenance) — pageSize, seed conflict, today, overrides, constants, layering

- **Files:** `query-engine.ts`, `saved-reports.ts`, `seed-defaults.ts`, `jalali.ts`, `excel-export.ts`, `personnel/service.ts`, `org-units/service.ts`, validators, `ingestion/contracts.ts`.
- **Change:**
  - Share one `REPORT_MAX_PAGE_SIZE = 500` between the Zod schema and execution so a saved report cannot store a spec the engine silently changes.
  - Seed the current academic year inside a transaction that first clears `is_current` (or use `onConflictDoUpdate`), avoiding a second-current unique violation.
  - Add `todayInTehran()` (`Intl` with `Asia/Tehran`) and use it for export filenames and default Jalali dates; test the 00:00–03:30 UTC edge.
  - `markManualOverrides` records only fields actually present in the parsed input, not Zod defaults.
  - Move duplicated role-type and dataset-key constants into one shared module each.
  - Move `SourceMeta` to a shared/core types module so ingestion no longer imports an org-units schema type.
- **Test:** each behavior gets a small unit/integration test (pageSize rejection, two-current-year seed, Tehran date edge, provenance on create, import-cycle-free layering).

---

## Phase 3 — Performance

### Task 11 (P1) — Pre-aggregate `personnel_load_balance`

- **Files:** `src/modules/reporting/datasets.ts` (lines 433-510).
- **Change:** replace the per-row correlated `string_agg` with a pre-aggregated qualified-disciplines derived table (or `LEFT JOIN LATERAL` per person), and aggregate assignments once per `(personnel_id, academic_year_id)` before joining. Add a default academic-year filter in the UI/engine so the cross join is not the common path.
- **Measure:** `EXPLAIN (ANALYZE, BUFFERS)` on a 5,000-person × 5-year fixture before/after; target: one assignments scan, no repeated subquery.
- **Test:** result equality against the old query on a deterministic fixture (snapshot both outputs).

### Task 12 (P2) — Normalized discipline key for balance joins

- **Files:** schema `unit_staffing_needs`, `assignments`; new migration; `datasets.ts` (lines 389-390).
- **Change:** add a stored generated `discipline_key uuid` = `COALESCE(teaching_discipline_id, '00000000-…')` on both tables, index it, and join on plain columns. Keep the existing partial unique index working (it can use the generated column).
- **Test:** balance output unchanged; `EXPLAIN` shows hash/merge join instead of expression join.

### Task 13 (P3) — Auth cleanup indexes and scheduling

- **Files:** `src/core/db/schema/auth.ts`, migration, `scripts/cleanup-auth.ts`, `package.json`, deployment docs.
- **Change:** indexes on `sessions(idle_expires_at)`, `sessions(absolute_expires_at)`, `otp_codes(expires_at)`, `rate_limit_buckets(window_expires_at)`; add a script that calls `cleanupExpiredAuthArtifacts`, plus a documented host cron/OpenBot routine to run it daily.
- **Test:** `EXPLAIN` on the cleanup deletes no longer seq-scans; script runs idempotently.

### Task 14 (P4) — Build/deploy polish

- **Files:** `Dockerfile`, `src/app/layout.tsx`.
- **Change:** BuildKit cache mounts for npm and `.next/cache`; make Agentation a dynamic import inside the development branch.
- **Acceptance:** second build is measurably faster; production bundle does not include Agentation.

### Deferred

- `pg_trgm` GIN indexes for leading-wildcard ILIKE: document the trigger threshold (e.g. when `personnel`/`org_units` pass ~10k rows) and do it later with a migration.
- Keyset pagination for deep OFFSET: defer until real usage shows the need.

---

## Phase 4 — Code shape (pure refactor, no behavior change)

### Task 15 — Split `personnel/service.ts`

- **Files:** `src/modules/personnel/` service files.
- **Change:** split into `personnel-service.ts`, `yearly-profile-service.ts`, `assignment-service.ts` with an `index.ts` re-exporting the current public API. No signature changes.

### Task 16 — Audit/transaction helper

- **Change:** extract the repeated `db.transaction` + `logAuditEvent` pattern into a small helper, apply it to the services touched in this plan.

### Task 17 — Verification of the refactor

- **Gate:** all tests unchanged and green; `git diff --stat` shows only moves and the helper.

---

## Phase 5 — Verification and release

- [x] Full `npm test` on `payesh_test`, `npm run typecheck`, `npm run build`.
- [ ] `docker compose build web` and `docker compose up`; confirm the web container reports `healthy` (H1 end-to-end). Blocked here: Docker Hub returned 403 while resolving the base image; `/api/health` was verified on a production `next start` instead.
- [x] Manual smoke: RTL login, dashboard, report page at 375/768/1280. (Only `/` exists today; checked at all three widths.)
- [x] Update the review document with a status table (fixed / deferred) and commit it, so the review and the code agree.
- [ ] Merge the branch after the gate is green. (Left to the user because the Docker check could not run here.)

---

## Definition of done

- Every High and Medium finding has a linked regression test.
- No fix removes a behavior listed in "What's solid" in the review.
- `npm test`, `npm run typecheck` and `npm run build` pass on the final commit.
- Deferred items are documented with a trigger condition, not silently dropped.
