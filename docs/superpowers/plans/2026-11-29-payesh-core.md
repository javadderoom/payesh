# Payesh Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Phase 1 of the Payesh regional Department of Education management and reporting platform: modular Next.js + PostgreSQL core with organizational units, personnel, obligated/non-obligated dual-role assignments, hour-based staffing balance, dynamic reporting with safe Excel export, RBAC, comprehensive audit logging, and domestic Iranian server deployment hardening.

**Architecture:** Single TypeScript Modular Monolith (`Next.js 15 App Router` + `PostgreSQL 17` + `Drizzle ORM`) organized into `src/core` (auth, RBAC, audit, normalization, Jalali, DB), `src/registry` (central module & dataset manifest registry), and `src/modules` (`catalogs`, `org-units`, `personnel`, `reporting`, `ingestion` contracts). All security controls, authorization checks, and report queries run strictly server-side with zero external runtime dependencies.

**Tech Stack:** Node 22, npm, Next.js 15 (App Router, standalone output), TypeScript (strict), Tailwind CSS, Drizzle ORM + `pg`, `@node-rs/argon2`, `zod`, `jalaali-js`, `exceljs`, self-hosted Vazirmatn font, Vitest, Playwright, Docker Compose (`compose.yaml`), Nginx (Iran-Only Geo-Blocking).

**Spec:** `docs/superpowers/specs/2026-11-29-payesh-core-design.md`

## Global Constraints

- Hosting: Domestic Iranian server (Docker), zero external runtime dependencies (no Google Fonts CDN, no external auth/SaaS, CSP `default-src 'self'`).
- Network: `Iran-Only Geo-Blocking` (IPv4 + IPv6) at reverse proxy/firewall with Persian 403 VPN/Kerio reminder page.
- Users: Strictly internal district office staff only; no public registration; no access for school principals/vice principals.
- Permissions: Simple module × action RBAC (`org_units`, `personnel`, `reports`, `admin`); NO field-level or row-level RBAC in Phase 1; enforced server-side on every action/route/query.
- Auth & Sessions: Argon2id passwords; DB-backed sessions (`HttpOnly`, `Secure`, `SameSite=Lax`), 2-hour sliding idle timeout, 12-hour absolute max; SMS OTP password reset (`ConsoleSmsProvider` exposes OTP to browser ONLY when `NODE_ENV=development` AND `DEV_EXPOSE_OTP_TO_CLIENT=true`, hard-disabled in production); `AuthProvider`/`SmsProvider`/`otp_codes` ready for future OTP login.
- Data Lifecycle: Soft delete only (`deleted_at`, `deleted_by`) on all core tables; explicit `created_by`, `updated_by` on all core tables; append-only `audit_logs` recording both writes AND sensitive reads (`personnel.view`, `report.execute`, `report.export`).
- Domain Model: Hours-based staffing balance (`obligated_hours` + `non_obligated_hours`); simultaneous dual roles in the same school (e.g., principal + teacher); `teaching_disciplines` at macro discipline level (no textbook/grade split); `IngestionAdapter` & `source_meta` prepared in code/schema without Phase 1 Excel upload UI; `org_units` student count columns remain as fallback values until the future Students module is attached (when student records exist for a school, real count takes precedence over `org_units` count).
- Localization & Mobile-First UI: Full Persian RTL (`dir="rtl"`), local Vazirmatn font, Jalali dates stored as UTC/ISO; tables convert to structured RTL cards on `< md`; strict row-density caps (mobile `<640px`: max 1 col forms/cards, max 2 KPI/actions; tablet `640–1024px`: max 2 cols; desktop `>=1024px`: max 2–3 cols forms/cards, max 4 compact KPIs); touch targets `>= 44px`; verified at `375px`, `768px`, `1280px`.

## Review Focus

1. **Excel Formula Injection in Report Exports:** A cell value beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` exported to `.xlsx` must be neutralized with a leading `'` so Excel cannot execute formulas — pinned in Task 7.
2. **OTP Leakage in Production Mode:** Requesting a password reset when `NODE_ENV=production` must NEVER include the OTP in HTTP responses/headers even if `DEV_EXPOSE_OTP_TO_CLIENT=true` is misconfigured — pinned in Task 3.
3. **Unmatched Surplus Assignments in School Balance:** A school with active assigned hours for a role/discipline that has NO `unit_staffing_needs` row must still appear in `school_staffing_balance` with `required_hours = 0` and positive surplus — pinned in Task 7.
4. **Soft-Deleted Key Re-Creation:** Soft-deleting an `org_unit` or `personnel` record must allow creating a new active record with the same `unit_code` or `national_code` without unique constraint violation while preserving the archived row — pinned in Task 2 & Task 5.
5. **Persian/Arabic Character & Digit Normalization:** Searching or deduplicating using Arabic `ي`/`ك` or Persian digits `۰-۹` must match normalized records identically across write and query paths — pinned in Task 1 & Task 6.

---

### Task 1: Project Scaffold, Local Fonts, Docker Base & Core Utilities

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `postcss.config.mjs`, `.env.example`, `.dockerignore`, `Dockerfile`, `compose.yaml`, `compose.override.yaml`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `public/fonts/vazirmatn/` (local WOFF2 font files via `vazirmatn` npm package copied at setup)
- Create: `src/core/normalization.ts`
- Create: `src/core/jalali.ts`
- Create: `src/core/db/index.ts`
- Create: `src/registry/module-registry.ts`
- Test: `tests/core/normalization.test.ts`, `tests/core/jalali.test.ts`, `tests/registry/module-registry.test.ts`

**Interfaces:**
- Consumes: none (foundation task)
- Produces:
  - `normalizePersianText(input: string): string`
  - `normalizeDigits(input: string): string`
  - `validateIranianNationalCode(input: string): { valid: boolean; normalized: string }`
  - `validateIranianMobile(input: string): { valid: boolean; normalized: string }`
  - `formatJalaliDate(date: Date | string | null): string`
  - `parseJalaliDate(jalali: string): Date`
  - `db` (Drizzle PostgreSQL client) and `pool` in `src/core/db/index.ts`
  - `ModuleManifest`, `registerModule(manifest: ModuleManifest): void`, `getRegisteredModules(): ModuleManifest[]` in `src/registry/module-registry.ts`

- [ ] **Step 1: Initialize Next.js 15 + TypeScript + Tailwind + Drizzle + Vitest workspace & Docker base**
  Configure `package.json` with dependencies (`next`, `react`, `react-dom`, `drizzle-orm`, `pg`, `@node-rs/argon2`, `zod`, `jalaali-js`, `exceljs`, `lucide-react`, `vazirmatn`) and devDependencies (`typescript`, `tailwindcss`, `@tailwindcss/postcss`, `drizzle-kit`, `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `jsdom`, `@playwright/test`, `tsx`, `@types/node`, `@types/pg`, `@types/react`, `@types/jalaali-js`). Copy Vazirmatn `.woff2` files into `public/fonts/vazirmatn/` so zero external font CDN is used. Configure `next.config.ts` with `output: 'standalone'` and strict security headers (`Content-Security-Policy: default-src 'self'; ...`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`). Add `compose.yaml` (pinned `postgres:17-alpine` with `pg_isready` healthcheck and named volume `pgdata`, app service `depends_on: db: condition: service_healthy`) and multi-stage non-root `Dockerfile` (`deps` → `builder` → `runner` with `USER nextjs`). Add `.env.example` with placeholders only.

- [ ] **Step 2: Write failing tests for normalization, Jalali conversion, and module registry**
  In `tests/core/normalization.test.ts`: assert `normalizePersianText("عربي كلاس ۱۲")` returns `"عربی کلاس 12"`; assert `validateIranianNationalCode("۰۰۱۲۳۴۵۶۷۸")` validates checksum and normalizes Persian digits (valid test code e.g. `"0010350829"` -> `valid: true`, invalid `"1111111111"` -> `valid: false`, wrong length -> `valid: false`); assert `validateIranianMobile("۰۹۱۲۳۴۵۶۷۸۹")` returns `{ valid: true, normalized: "09123456789" }`.
  In `tests/core/jalali.test.ts`: assert `formatJalaliDate(new Date("2026-03-21T00:00:00Z"))` returns `"1405/01/01"` and `parseJalaliDate("۱۴۰۵/۰۱/۰۱")` round-trips to `2026-03-21` UTC.
  In `tests/registry/module-registry.test.ts`: assert registering a `ModuleManifest` exposes its key, nav item, permissions, and datasets, and rejects duplicate keys.

- [ ] **Step 3: Run tests to verify they fail**
  Run: `npx vitest run tests/core/normalization.test.ts tests/core/jalali.test.ts tests/registry/module-registry.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `normalization.ts`, `jalali.ts`, `db/index.ts`, `module-registry.ts`, and RTL root layout**
  Implement exact signatures in `src/core/normalization.ts`, `src/core/jalali.ts`, `src/core/db/index.ts` (pooled `pg.Pool` singleton with safe `max: 20`, `idleTimeoutMillis: 30000`), and `src/registry/module-registry.ts`. Configure `src/app/layout.tsx` (`<html lang="fa" dir="rtl">`) and `src/app/globals.css` loading local Vazirmatn WOFF2.

- [ ] **Step 5: Run tests and compose validation to verify they pass**
  Run: `npx vitest run tests/core/ tests/registry/` and `docker compose config --quiet`
  Expected: All Vitest specs PASS; `docker compose config --quiet` exits 0.

- [ ] **Step 6: Commit**
  ```bash
  git add package.json package-lock.json tsconfig.json next.config.ts vitest.config.ts postcss.config.mjs .env.example .dockerignore Dockerfile compose.yaml compose.override.yaml public/fonts src/ tests/
  git commit -m "chore: scaffold Next.js modular monolith, Docker Postgres setup, and core utilities"
  ```

---

### Task 2: PostgreSQL Schema, Migrations, Ingestion Contracts & Default Seeds

**Files:**
- Create: `drizzle.config.ts`
- Create: `src/core/db/schema/enums.ts`
- Create: `src/core/db/schema/auth.ts`
- Create: `src/core/db/schema/catalogs.ts`
- Create: `src/core/db/schema/org-units.ts`
- Create: `src/core/db/schema/personnel.ts`
- Create: `src/core/db/schema/reporting.ts`
- Create: `src/core/db/schema/ingestion.ts`
- Create: `src/core/db/schema/index.ts`
- Create: `src/core/db/seed-defaults.ts`
- Create: `src/modules/ingestion/contracts.ts`
- Test: `tests/db/schema-constraints.test.ts`

**Interfaces:**
- Consumes: `db`, `pool` from `src/core/db/index.ts`
- Produces:
  - All Drizzle table definitions exported from `src/core/db/schema/index.ts`: `users`, `roles`, `userRoles`, `sessions`, `otpCodes`, `rateLimitBuckets`, `auditLogs`, `academicYears`, `teachingDisciplines`, `orgUnits`, `unitStaffingNeeds`, `personnel`, `personnelQualifiedDisciplines`, `personnelYearlyProfiles`, `assignments`, `savedReports`, `ingestionRuns`
  - `seedDefaultRolesAndCatalogs(): Promise<void>` in `src/core/db/seed-defaults.ts` (idempotent; seeds the 5 spec roles and initial current academic year)
  - `SourceMeta`, `IngestionSourceType`, `IngestionAdapter<TInput, TNormalized>`, `markManualOverrides(existing: SourceMeta | null, fields: string[]): SourceMeta` in `src/modules/ingestion/contracts.ts`

- [ ] **Step 1: Write Drizzle schema modules with Postgres best practices**
  Follow `supabase-postgres-best-practices`:
  - Use `uuid` PKs (`defaultRandom()`), `timestamp(..., { withTimezone: true })` for all timestamps, `numeric('obligated_hours', { precision: 5, scale: 2 })` for hour columns.
  - Add shared audit/soft-delete columns (`created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at`, `deleted_by`) on all 5 core tables (`org_units`, `unit_staffing_needs`, `personnel`, `personnel_yearly_profiles`, `assignments`).
  - Add **partial unique indexes** (`WHERE deleted_at IS NULL`) for `org_units.unit_code`, `personnel.national_code`, `personnel.personnel_code` (when not null), and `unit_staffing_needs` on `(academic_year_id, org_unit_id, role_type, COALESCE(teaching_discipline_id, '00000000-0000-0000-0000-000000000000'))`.
  - Add explicit B-tree indexes on all FK columns and `audit_logs(created_at, module, actor_id)`; GIN index on `teaching_disciplines.aliases` if queried.
  - Do NOT put a unique constraint on `assignments(academic_year_id, personnel_id, org_unit_id)` so dual roles (e.g., principal + teacher) and multiple decrees work cleanly.
  - Implement `src/modules/ingestion/contracts.ts` (`IngestionAdapter` interface + `markManualOverrides` helper) and `src/core/db/seed-defaults.ts`.

- [ ] **Step 2: Generate and apply SQL migrations against local Docker Postgres**
  Run: `docker compose up -d db` then `npx drizzle-kit generate && npx drizzle-kit migrate`
  Expected: Migration SQL files generated in `drizzle/` and applied cleanly with exit code 0.

- [ ] **Step 3: Write failing integration test for schema constraints and default seeds**
  In `tests/db/schema-constraints.test.ts`:
  - Test `seedDefaultRolesAndCatalogs()` creates the 5 default roles idempotently.
  - Test **Review Focus #4**: insert `org_unit` with `unit_code = 'SCH-100'`, soft-delete it (`deleted_at = NOW()`), then insert a second active `org_unit` with `unit_code = 'SCH-100'` -> succeeds; inserting a second *active* `'SCH-100'` -> fails with unique violation (`23505`). Repeat for `personnel.national_code`.
  - Test dual-role assignments: insert two active `assignments` for the same `(academic_year_id, personnel_id, org_unit_id)` (`principal` 12h + `teacher` Arabic 12h) -> succeeds.
  - Test `markManualOverrides` preserves previous overrides and adds newly edited fields without duplicates.

- [ ] **Step 4: Run schema constraint tests**
  Run: `npx vitest run tests/db/schema-constraints.test.ts`
  Expected: PASS (all constraint & seed assertions pass against Postgres).

- [ ] **Step 5: Commit**
  ```bash
  git add drizzle.config.ts drizzle/ src/core/db/schema/ src/core/db/seed-defaults.ts src/modules/ingestion/contracts.ts tests/db/schema-constraints.test.ts
  git commit -m "feat(db): add core PostgreSQL schema, partial unique indexes, migrations, and ingestion contracts"
  ```

---

### Task 3: Authentication, 2-Hour Sessions, DB Rate Limiting, SMS OTP Reset & Admin Bootstrap

**Files:**
- Create: `src/core/auth/password.ts`
- Create: `src/core/auth/session.ts`
- Create: `src/core/auth/rate-limit.ts`
- Create: `src/core/auth/sms-provider.ts`
- Create: `src/core/auth/auth-service.ts`
- Create: `src/middleware.ts`
- Create: `scripts/admin-bootstrap.ts`
- Test: `tests/core/auth.test.ts`

**Interfaces:**
- Consumes: `db`, `users`, `sessions`, `otpCodes`, `rateLimitBuckets`, `roles`, `userRoles` from Task 2; `normalizeDigits`, `validateIranianMobile` from Task 1
- Produces:
  - `hashPassword(plain: string): Promise<string>`, `verifyPassword(hash: string, plain: string): Promise<boolean>`, `validatePasswordStrength(plain: string): { valid: boolean; errors: string[] }`
  - `createSession(userId: string, ip: string, userAgent: string): Promise<{ token: string; sessionId: string }>`, `validateAndTouchSession(token: string): Promise<SessionUser | null>`, `revokeSession(sessionId: string): Promise<void>`, `revokeAllUserSessions(userId: string): Promise<void>`
  - `checkAndConsumeRateLimit(key: string, maxAttempts: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number }>`
  - `SmsProvider`, `getSmsProvider(): SmsProvider`, `shouldExposeOtpToClient(): boolean`
  - `AuthProvider` interface (pluggable for future OTP login), `loginWithPassword(...)`, `requestPasswordResetOtp(identifier: string, ip: string)`, `confirmPasswordResetOtp(identifier: string, code: string, newPassword: string, ip: string)`, `changePassword(userId: string, currentPassword: string, newPassword: string)`, `getCurrentUser(): Promise<SessionUser | null>`

- [ ] **Step 1: Write failing tests covering auth flows and security abuse cases**
  In `tests/core/auth.test.ts`:
  - Password hashing with Argon2id verifies valid password and rejects wrong password; weak password (<10 chars or missing complexity) rejected.
  - Session lifecycle: `validateAndTouchSession` succeeds within 2 hours (120 min) and slides `idle_expires_at` forward; fails when `idle_expires_at` is past 2 hours OR `absolute_expires_at` (12 hours) is exceeded; fails immediately after `revokeAllUserSessions`.
  - Generic error message on wrong password vs nonexistent user (no enumeration); inactive user rejected.
  - DB rate limiter blocks the 11th login attempt within 15 minutes (`allowed: false`).
  - SMS OTP reset: generates 6-digit OTP stored hashed (`expires_at` = 3 min), rejects expired/wrong OTP, locks after 5 attempts, updates password and revokes all existing sessions on success.
  - **Review Focus #2:** `shouldExposeOtpToClient()` returns `true` ONLY when `NODE_ENV === 'development'` AND `DEV_EXPOSE_OTP_TO_CLIENT === 'true'`, and strictly returns `false` when `NODE_ENV === 'production'` even if `DEV_EXPOSE_OTP_TO_CLIENT === 'true'`.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/core/auth.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 3: Implement auth modules, middleware, and `admin:bootstrap` CLI**
  - Store only SHA-256 hash of random 32-byte session token in `sessions.token_hash`; set cookie `payesh_session` (`httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'lax'`, `path: '/'`).
  - `SESSION_IDLE_MS = 2 * 60 * 60 * 1000` (2h), `SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000` (12h).
  - Never return `passwordHash`, `totpSecretEncrypted`, or `codeHash` from any auth helper.
  - Implement `scripts/admin-bootstrap.ts` (wired as `"admin:bootstrap": "tsx scripts/admin-bootstrap.ts"` in `package.json`) that seeds default roles, prompts or reads env vars for initial Super Admin username/national_code/mobile/password, enforces password strength, and sets `must_change_password = true`.
  - Implement `src/middleware.ts` to protect all non-public routes (redirect unauthenticated users to `/login`; redirect authenticated users with `must_change_password = true` to `/change-password`; enforce same-origin check on state-changing requests).

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/core/auth.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/core/auth/ src/middleware.ts scripts/admin-bootstrap.ts package.json tests/core/auth.test.ts
  git commit -m "feat(auth): implement Argon2id auth, 2h DB sessions, rate limiting, SMS OTP reset, and admin bootstrap"
  ```

---

### Task 4: Module-Based RBAC, Append-Only Audit Log, Catalogs & Admin Service

**Files:**
- Create: `src/core/rbac/permissions.ts`
- Create: `src/core/audit/audit-service.ts`
- Create: `src/modules/catalogs/service.ts`
- Create: `src/modules/catalogs/manifest.ts`
- Create: `src/modules/admin/service.ts`
- Create: `src/modules/admin/manifest.ts`
- Test: `tests/core/rbac-audit.test.ts`

**Interfaces:**
- Consumes: `db`, schema tables from Task 2; `SessionUser`, `revokeAllUserSessions`, `hashPassword` from Task 3; `normalizePersianText` from Task 1
- Produces:
  - `PermissionKey` union (`org_units:view`, `org_units:edit`, `personnel:view`, `personnel:edit`, `reports:view`, `reports:export`, `admin:manage_users_roles`, `admin:manage_catalogs`, `admin:view_audit_logs`)
  - `hasPermission(user: SessionUser, perm: PermissionKey): boolean`, `requirePermission(user: SessionUser | null, perm: PermissionKey): void` (throws `ForbiddenError` / `UnauthorizedError`)
  - `logAuditEvent(input: AuditEventInput): Promise<void>`, `queryAuditLogs(actor: SessionUser, filters: AuditQueryFilters): Promise<PaginatedResult<AuditLogRow>>`
  - `listAcademicYears`, `createAcademicYear`, `setCurrentAcademicYear`, `listTeachingDisciplines`, `createTeachingDiscipline`, `updateTeachingDiscipline`, `resolveDisciplineByNameOrAlias(name: string)` in `src/modules/catalogs/service.ts`
  - `createUserByAdmin`, `updateUserRoles`, `deactivateUser`, `resetUserPasswordByAdmin`, `listRoles`, `saveRole` in `src/modules/admin/service.ts`

- [ ] **Step 1: Write failing tests for RBAC enforcement, audit logging, catalogs, and admin operations**
  In `tests/core/rbac-audit.test.ts`:
  - Assert a user with Finance/Viewer role (`personnel:view`, `reports:view`) passes `requirePermission(..., 'personnel:view')` and throws `ForbiddenError` on `'personnel:edit'` and `'admin:view_audit_logs'`.
  - Assert `logAuditEvent` writes append-only records for both write actions (`user.create`) and usage actions (`personnel.view`, `report.execute`, `report.export`); `queryAuditLogs` rejects users lacking `'admin:view_audit_logs'`.
  - Assert `deactivateUser` marks user inactive, revokes all active sessions immediately, and logs audit event.
  - Assert `resolveDisciplineByNameOrAlias("زبان عربي")` resolves to `"عربی"` using normalized alias lookup.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/core/rbac-audit.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement RBAC, Audit Service, Catalogs Service, and Admin Service**
  Wire `logAuditEvent` into auth events in `src/core/auth/auth-service.ts` as well (`auth.login_success`, `auth.login_failed`, `auth.password_reset_request`, `auth.password_reset_complete`, `auth.logout`). Ensure `admin` service never allows creating a user without a valid Iranian `mobile` and always sets `must_change_password = true` on initial/admin-reset passwords.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/core/rbac-audit.test.ts tests/core/auth.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/core/rbac/ src/core/audit/ src/core/auth/auth-service.ts src/modules/catalogs/ src/modules/admin/ tests/core/rbac-audit.test.ts
  git commit -m "feat(core): add module RBAC, append-only audit log, catalogs, and admin user/role management"
  ```

---

### Task 5: Organizational Units & School Staffing Needs Module (`modules/org-units`)

**Files:**
- Create: `src/modules/org-units/validators.ts`
- Create: `src/modules/org-units/service.ts`
- Create: `src/modules/org-units/manifest.ts`
- Test: `tests/modules/org-units.test.ts`

**Interfaces:**
- Consumes: `db`, `orgUnits`, `unitStaffingNeeds` from Task 2; `requirePermission`, `logAuditEvent` from Task 4; `normalizePersianText`, `normalizeDigits` from Task 1; `markManualOverrides` from Task 2
- Produces:
  - `listOrgUnits(actor, filters)`, `getOrgUnitDetail(actor, id)`, `createOrgUnit(actor, input)`, `updateOrgUnit(actor, id, input)`, `softDeleteOrgUnit(actor, id)`, `restoreOrgUnit(actor, id)`
  - `listUnitStaffingNeeds(actor, orgUnitId, academicYearId)`, `upsertUnitStaffingNeed(actor, input)`, `softDeleteUnitStaffingNeed(actor, id)`

- [ ] **Step 1: Write failing tests for Org Units and School Staffing Needs**
  In `tests/modules/org-units.test.ts`:
  - Creating an `admin_unit` without `unit_code` auto-generates sequential `ADM-01`, `ADM-02` code; creating a `school` requires explicit `unit_code`.
  - Records store `created_by`, `updated_by`, and `source_meta.manual_overrides` for edited fields; every mutation writes an audit log entry with before/after summary.
  - **Review Focus #4:** Soft-deleting a school hides it from active listings and allows creating a new active school with the same `unit_code`; `restoreOrgUnit` succeeds when no active duplicate exists and rejects when a conflict exists.
  - `upsertUnitStaffingNeed`: accepts `role_type: 'teacher'` + `teaching_discipline_id` + `required_hours: 24`; rejects `role_type: 'teacher'` without `teaching_discipline_id`; accepts `role_type: 'parvareshi_trainer'` with `teaching_discipline_id: null` and `required_hours: 18` (optional `required_headcount: 1`).
  - Unauthorized actor (lacking `org_units:edit`) throws `ForbiddenError`.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/modules/org-units.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `org-units` validators, service, and module manifest**
  Normalize all Persian text & digit inputs on write and search. Enforce `requirePermission` on every function.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/modules/org-units.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/modules/org-units/ tests/modules/org-units.test.ts
  git commit -m "feat(org-units): implement schools, admin units, and hour-based staffing needs service"
  ```

---

### Task 6: Personnel, Yearly Obligated Profiles & Dual-Role Assignments Module (`modules/personnel`)

**Files:**
- Create: `src/modules/personnel/validators.ts`
- Create: `src/modules/personnel/service.ts`
- Create: `src/modules/personnel/manifest.ts`
- Test: `tests/modules/personnel.test.ts`

**Interfaces:**
- Consumes: `db`, `personnel`, `personnelQualifiedDisciplines`, `personnelYearlyProfiles`, `assignments` from Task 2; `requirePermission`, `logAuditEvent` from Task 4; `normalizePersianText`, `validateIranianNationalCode`, `validateIranianMobile` from Task 1; `markManualOverrides` from Task 2
- Produces:
  - `listPersonnel(actor, filters)`, `getPersonnelDetail(actor, id, ip)` (logs `personnel.view` + returns `createdByName`/`updatedByName`), `createPersonnel(actor, input)`, `updatePersonnel(actor, id, input)`, `softDeletePersonnel(actor, id)`, `restorePersonnel(actor, id)`
  - `upsertPersonnelYearlyProfile(actor, input)`
  - `listAssignments(actor, filters)`, `createAssignment(actor, input)`, `updateAssignment(actor, id, input)`, `softDeleteAssignment(actor, id)`

- [ ] **Step 1: Write failing tests for Personnel, Yearly Profiles, Dual-Role Assignments, and View Audit**
  In `tests/modules/personnel.test.ts`:
  - Rejects invalid Iranian national code; **Review Focus #5:** accepts Persian digits `"۰۰۱۰۳۵۰۸۲۹"` and Arabic characters in names, stores normalized values, and finds the record when searching with Arabic `ي`/`ك`.
  - `getPersonnelDetail` writes a `personnel.view` event to `audit_logs` with `actor_id` and `entity_id`, and returns creator/updater display names.
  - Dual-role assignment test: assign the same person in the same school and academic year as BOTH `principal` (`obligated_hours: 12, non_obligated_hours: 0`) AND `teacher` Arabic (`obligated_hours: 12, non_obligated_hours: 6`) -> both active assignments persist and return cleanly.
  - Yearly profile test: `upsertPersonnelYearlyProfile` sets `obligated_hours_target = 20` (e.g. reduced hours for seniority) for year `1405-1406` without altering `default_obligated_hours = 24`.
  - Soft-deleting a personnel record excludes it from default lists while keeping historical audit records intact.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/modules/personnel.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `personnel` validators, service, and module manifest**
  Validate `obligated_hours >= 0`, `non_obligated_hours >= 0`, and `obligated_hours + non_obligated_hours > 0`. Require `teaching_discipline_id` when `role_type === 'teacher'` and forbid it for non-teaching roles (`principal`, `vice_principal`, `counselor`, `parvareshi_trainer`, `admin_staff`).

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/modules/personnel.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/modules/personnel/ tests/modules/personnel.test.ts
  git commit -m "feat(personnel): implement personnel, qualifications, yearly obligated hours, and dual-role assignments"
  ```

---

### Task 7: Dynamic Report Engine, Hour-Based Balance Datasets & Safe Excel Export (`modules/reporting`)

**Files:**
- Create: `src/modules/reporting/datasets.ts`
- Create: `src/modules/reporting/query-engine.ts`
- Create: `src/modules/reporting/saved-reports.ts`
- Create: `src/modules/reporting/excel-export.ts`
- Create: `src/modules/reporting/manifest.ts`
- Test: `tests/modules/reporting.test.ts`

**Interfaces:**
- Consumes: `db`, schema tables from Task 2; `requirePermission`, `hasPermission`, `logAuditEvent` from Task 4; `normalizePersianText` from Task 1
- Produces:
  - `REPORT_DATASETS`, `getPermittedDatasets(user: SessionUser): ReportDatasetMeta[]`
  - `ReportQuerySpec`, `executeReport(actor: SessionUser, spec: ReportQuerySpec, ip: string): Promise<ReportResult>` (logs `report.execute`)
  - `listSavedReports(actor)`, `saveReportTemplate(actor, input)`, `deleteSavedReport(actor, id)`
  - `exportReportToExcelBuffer(actor: SessionUser, spec: ReportQuerySpec, ip: string): Promise<{ buffer: Buffer; filename: string }>` (logs `report.export`)
  - `neutralizeExcelCell(value: unknown): unknown`

- [ ] **Step 1: Write failing tests for all 5 datasets, `HAVING`, `LEFT JOIN`, RBAC, and Excel safety**
  In `tests/modules/reporting.test.ts`:
  - `assignments` dataset: filter by `discipline = عربی` and `academic_year` returns all Arabic teachers across multiple schools with separate `obligated_hours` and `non_obligated_hours`.
  - `school_staffing_balance` dataset:
    - School A needs 24h Arabic and has 0 assigned -> returns row with `required_hours: 24, assigned_obligated_hours: 0, balance_hours: -24`.
    - **Review Focus #3:** School B has NO `unit_staffing_needs` row for Arabic, yet has 12h assigned Arabic -> returns row with `required_hours: 0, total_assigned_hours: 12, balance_hours: +12`.
    - Dual-role principal (12h) + Arabic teacher (12h) in School C contributes 12h to School C's `principal` balance and 12h to School C's `teacher/Arabic` balance.
  - `personnel_load_balance` dataset:
    - Uses `COALESCE(yearly.obligated_hours_target, personnel.default_obligated_hours)`.
    - Returns personnel with 0 active assignments (`assigned_obligated_hours: 0, obligated_gap: -24`).
    - Supports `HAVING` filter (`obligated_gap < 0`) to list all under-allocated staff.
  - Security & audit:
    - Finance/Viewer role without `org_units:view` receives `ForbiddenError` on `school_staffing_balance`.
    - Unregistered/malicious column name (e.g. `"1; DROP TABLE users--"`) throws validation error (allowlist rejection).
    - `executeReport` logs `report.execute` and `exportReportToExcelBuffer` logs `report.export`.
  - **Review Focus #1:** `neutralizeExcelCell("=CMD|' /C calc'!A0")` returns `"'=CMD|' /C calc'!A0"`; same for leading `+`, `-`, `@`, `\t`, `\r`; normal negative numbers passed as JS `number` (`-12`) stay numeric.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/modules/reporting.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement datasets, allowlisted query builder, saved reports, and `exceljs` exporter**
  Build parameterized SQL/Drizzle queries strictly from allowlisted dataset column definitions (`datasets.ts`). In `school_staffing_balance`, combine `unit_staffing_needs` and active `assignments` via `FULL OUTER JOIN` (aggregated by `(academic_year_id, org_unit_id, role_type, teaching_discipline_id)`) so both unmet needs and undeclared surpluses appear accurately. Format `.xlsx` sheets with RTL view (`views: [{ rightToLeft: true }]`), bold Persian header row, and `neutralizeExcelCell` on every string cell.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/modules/reporting.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/modules/reporting/ tests/modules/reporting.test.ts
  git commit -m "feat(reporting): implement allowlisted dynamic report engine, hour balance datasets, and safe Excel export"
  ```

---

### Task 8: Mobile-First RTL Design System, Responsive Primitives & Auth UI

**Files:**
- Create: `src/components/ui/responsive-data-view.tsx`
- Create: `src/components/ui/responsive-form-grid.tsx`
- Create: `src/components/ui/action-bar.tsx`
- Create: `src/components/ui/jalali-date-input.tsx`
- Create: `src/components/ui/filter-drawer.tsx`
- Create: `src/components/layout/app-shell.tsx`
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(auth)/forgot-password/page.tsx`
- Create: `src/app/(auth)/change-password/page.tsx`
- Create: `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/app/api/auth/forgot-password/route.ts`, `src/app/api/auth/reset-password/route.ts`, `src/app/api/auth/change-password/route.ts`
- Test: `tests/ui/responsive-data-view.test.tsx`

**Interfaces:**
- Consumes: `src/core/auth/*`, `src/core/rbac/permissions.ts`, `src/core/jalali.ts`, `src/registry/module-registry.ts`
- Produces:
  - `<ResponsiveDataView columns rows renderCard emptyState />` (table on `md:block`, stacked single-column RTL cards on `< md`)
  - `<ResponsiveFormGrid columns?: 2 | 3 />` (strictly `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` — enforces spec row-density caps)
  - `<ActionBar primaryActions secondaryActions />` (caps visible inline buttons to 2 on `< sm`, moves extras into accessible dropdown)
  - `<FilterDrawer />` (slide-over drawer on mobile, collapsible panel on desktop)
  - `<AppShell user navItems />` (role-filtered navigation; hides unauthorized modules)

- [ ] **Step 1: Write failing UI unit tests for responsive primitives**
  In `tests/ui/responsive-data-view.test.tsx`:
  - Assert `ResponsiveDataView` renders both desktop table markup (`hidden md:block`) and mobile card list (`md:hidden grid-cols-1`) with identical row data.
  - Assert `ResponsiveFormGrid` applies `grid-cols-1` base class (never multi-column on `< 640px`) and caps desktop columns at 2 or 3.
  - Assert `ActionBar` renders secondary actions behind a dropdown trigger on narrow viewports rather than inline crowding.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/ui/responsive-data-view.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement RTL UI primitives, AppShell, Auth API routes, and Auth pages**
  Apply clean Persian RTL styling with local Vazirmatn font, `min-h-[44px]` touch targets on all buttons/inputs, and high-contrast accessible palette. On `/forgot-password`, if the API returns `{ devOtp }` (only possible in `development` with explicit flag), log it cleanly via `console.info('[DEV OTP]', devOtp)`.

- [ ] **Step 4: Run tests and production build check**
  Run: `npx vitest run tests/ui/responsive-data-view.test.tsx` and `npm run build`
  Expected: Vitest PASS and `next build` succeeds with zero TypeScript errors.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/ src/app/ tests/ui/
  git commit -m "feat(ui): build mobile-first RTL layout, responsive primitives, and auth flows"
  ```

---

### Task 9: Core Domain Pages (Dashboard, Org Units, Personnel, Admin & Audit Logs)

**Files:**
- Create: `src/app/(portal)/layout.tsx`
- Create: `src/app/(portal)/page.tsx` (Dashboard with KPI cards `grid-cols-2 lg:grid-cols-4` + shortage/surplus alerts)
- Create: `src/app/(portal)/org-units/page.tsx`, `src/app/(portal)/org-units/[id]/page.tsx`, `src/app/(portal)/org-units/actions.ts`
- Create: `src/app/(portal)/personnel/page.tsx`, `src/app/(portal)/personnel/[id]/page.tsx`, `src/app/(portal)/personnel/actions.ts`
- Create: `src/app/(portal)/admin/users/page.tsx`, `src/app/(portal)/admin/roles/page.tsx`, `src/app/(portal)/admin/catalogs/page.tsx`, `src/app/(portal)/admin/audit-logs/page.tsx`, `src/app/(portal)/admin/actions.ts`
- Test: `tests/e2e/core-flows.spec.ts` (Playwright)

**Interfaces:**
- Consumes: `src/modules/org-units/service.ts`, `src/modules/personnel/service.ts`, `src/modules/admin/service.ts`, `src/modules/catalogs/service.ts`, `src/core/audit/audit-service.ts`, UI primitives from Task 8
- Produces: Complete end-to-end portal UI for managing schools/admin units, staffing needs, personnel, yearly obligated profiles, dual-role assignments, admin users/roles/catalogs, and audit log viewer

- [ ] **Step 1: Implement portal Server Components and validated Server Actions**
  - Every Server Action validates input with Zod and invokes the corresponding module service (which enforces RBAC & audit logging).
  - `/org-units/[id]` displays school metadata, `created_by`/`updated_by` provenance footer, and inline staffing needs list + add/edit/soft-delete modal using `ResponsiveDataView` & `ResponsiveFormGrid`.
  - `/personnel/[id]` invokes `getPersonnelDetail` (recording `personnel.view`), shows provenance footer, qualified roles & teaching disciplines, yearly obligated hours override, and multi-row assignments table/cards (making adding simultaneous principal + teacher rows effortless).
  - `/admin/*` pages guard against missing `admin:*` permissions server-side and render `ResponsiveDataView` for users, roles, catalogs, and filterable audit logs.

- [ ] **Step 2: Write Playwright E2E + responsive viewport verification tests**
  In `tests/e2e/core-flows.spec.ts`:
  - Login as bootstrapped Super Admin -> forced redirect to `/change-password` -> set new password -> lands on `/`.
  - Create school + add Arabic 24h need -> create personnel (qualified Arabic + Principal) -> add dual-role assignments (12h Principal + 12h Arabic Teacher) -> visit `/personnel/[id]` and verify `personnel.view` appears in `/admin/audit-logs`.
  - Responsive layout check at `375x812` (mobile), `768x1024` (tablet), and `1280x800` (desktop) across `/`, `/org-units`, `/personnel`, `/personnel/[id]`: assert `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) and mobile cards are visible while desktop table is hidden at `375px`.

- [ ] **Step 3: Run E2E tests against live dev/prod server**
  Run: `npx playwright test tests/e2e/core-flows.spec.ts`
  Expected: All E2E flows and 3-viewport responsive checks PASS.

- [ ] **Step 4: Commit**
  ```bash
  git add src/app/\(portal\)/ tests/e2e/core-flows.spec.ts
  git commit -m "feat(portal): implement dashboard, org units, personnel, dual-role assignments, and admin UI"
  ```

---

### Task 10: Dynamic Report Builder UI, Iran-Only Deployment Hardening & Final Verification

**Files:**
- Create: `src/app/(portal)/reports/page.tsx`
- Create: `src/app/(portal)/reports/builder/page.tsx`
- Create: `src/app/api/reports/execute/route.ts`
- Create: `src/app/api/reports/export/route.ts`
- Create: `src/app/api/reports/saved/route.ts`
- Create: `src/app/api/health/route.ts`
- Create: `deploy/nginx/payesh.conf`
- Create: `deploy/nginx/403-geo.html`
- Create: `deploy/scripts/update-iran-geoip.sh`
- Create: `deploy/scripts/backup-postgres.sh`
- Modify: `compose.yaml` (add production `nginx` reverse-proxy profile/service + `/api/health` check)
- Test: `tests/e2e/reports-and-security.spec.ts`

**Interfaces:**
- Consumes: `src/modules/reporting/*` from Task 7, UI primitives from Task 8
- Produces: Full interactive Report Builder UI + printable RTL view + `.xlsx` download + domestic production deployment stack with Iran-Only Geo-Blocking and encrypted daily Postgres backup script

- [ ] **Step 1: Implement Report API routes and mobile-friendly Report Builder UI**
  - `/reports`: lists permitted datasets and saved report templates (`ResponsiveDataView` cards on mobile).
  - `/reports/builder`: dataset selector, column checklist, `FilterDrawer` (mobile slide-over / desktop sidebar) for multi-condition `AND` filters, `GROUP BY` + `HAVING` controls, live results in `ResponsiveDataView`, Save Template dialog, `.xlsx` download button, and clean RTL `@media print` stylesheet.
  - `/api/health`: returns `{ status: "ok" }` after lightweight `SELECT 1` DB check (no internal details exposed on error).

- [ ] **Step 2: Add domestic production hardening artifacts (`deploy/`) and update `compose.yaml`**
  - `deploy/nginx/payesh.conf`: HTTPS/TLS termination, strict security headers (CSP `default-src 'self'`, HSTS, `X-Frame-Options: DENY`), GeoIP2 / `geo $is_iran_ip` block covering both IPv4 and IPv6 returning HTTP `403` with `deploy/nginx/403-geo.html` (Persian message reminding district staff to turn off Kerio/foreign VPN).
  - `deploy/scripts/update-iran-geoip.sh`: weekly cron-ready script updating Iran IPv4/IPv6 CIDR include file & reloading Nginx safely.
  - `deploy/scripts/backup-postgres.sh`: daily `pg_dump` compressed + GPG/OpenSSL encrypted backup with retention rotation.

- [ ] **Step 3: Write Playwright E2E test for Report Builder, Excel download, and RBAC UI boundary**
  In `tests/e2e/reports-and-security.spec.ts`:
  - Run `school_staffing_balance` filtered by Arabic -> verify school gap displays accurately, save as template, download `.xlsx` and verify non-empty response with `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` content type.
  - Verify responsive layout of `/reports/builder` at `375px`, `768px`, `1280px` (zero horizontal overflow; filter drawer opens cleanly on mobile).
  - Verify non-admin viewer role cannot see `/admin` menu items and receives 403 on `/api/reports/execute` for forbidden datasets.

- [ ] **Step 4: Run complete verification suite & security audit**
  Run:
  - `npx vitest run`
  - `npx playwright test`
  - `npm run build`
  - `npm audit --omit=dev`
  - `docker compose config --quiet`
  Expected: All unit/integration/E2E tests PASS, production build succeeds, zero unmitigated high/critical vulnerabilities in runtime deps, Compose config valid.

- [ ] **Step 5: Commit**
  ```bash
  git add src/app/ deploy/ compose.yaml tests/e2e/reports-and-security.spec.ts
  git commit -m "feat(reporting,deploy): add dynamic report builder UI, Iran-only Nginx Geo-blocking, and encrypted backups"
  ```
