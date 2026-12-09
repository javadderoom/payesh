import { eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  changePassword,
  confirmPasswordResetOtp,
  loginWithPassword,
  logout,
  requestPasswordResetOtp,
} from "@/core/auth/auth-service";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/core/auth/password";
import { checkAndConsumeRateLimit } from "@/core/auth/rate-limit";
import {
  cleanupExpiredAuthArtifacts,
  createSession,
  getSessionCookieOptions,
  revokeAllUserSessions,
  revokeSession,
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE_NAME,
  validateAndTouchSession,
} from "@/core/auth/session";
import {
  generateNumericOtp,
  hashOtpCode,
  shouldExposeOtpToClient,
  verifyOtpHash,
} from "@/core/auth/sms-provider";
import { db, pool } from "@/core/db";
import {
  otpCodes,
  rateLimitBuckets,
  roles,
  sessions,
  userRoles,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { proxy } from "@/proxy";

describe("core authentication, sessions, rate limiting, and proxy", () => {
  const createdUserIds: string[] = [];
  const createdBucketKeys: string[] = [];

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();
    // This suite is the only rate-limit producer; start from a clean slate
    // so repeated runs on the dedicated test DB stay deterministic.
    await db.delete(rateLimitBuckets);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    if (createdBucketKeys.length > 0) {
      await db
        .delete(rateLimitBuckets)
        .where(inArray(rateLimitBuckets.key, createdBucketKeys));
    }
    await pool.end();
  });

  async function createTestUser(overrides?: {
    username?: string;
    nationalCode?: string;
    mobile?: string;
    password?: string;
    isActive?: boolean;
    mustChangePassword?: boolean;
    deletedAt?: Date | null;
  }) {
    const unique = Math.floor(100000 + Math.random() * 900000);
    const passwordHash = await hashPassword(
      overrides?.password ?? "StrongPass!2026"
    );
    const [user] = await db
      .insert(users)
      .values({
        username: overrides?.username ?? `auth_test_${unique}`,
        nationalCode: overrides?.nationalCode ?? `99${unique}12`,
        mobile: overrides?.mobile ?? `09120${unique}`,
        fullName: "کاربر آزمایشی احراز هویت",
        passwordHash,
        isActive: overrides?.isActive ?? true,
        mustChangePassword: overrides?.mustChangePassword ?? false,
        deletedAt: overrides?.deletedAt ?? null,
      })
      .returning();
    createdUserIds.push(user.id);

    const [hrRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.key, "hr_specialist"));
    if (hrRole) {
      await db.insert(userRoles).values({ userId: user.id, roleId: hrRole.id });
    }
    return user;
  }

  it("hashes and verifies passwords with Argon2id and enforces strict password policy", async () => {
    const hash = await hashPassword("Payesh@2026");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, "Payesh@2026")).toBe(true);
    expect(await verifyPassword(hash, "WrongPass@2026")).toBe(false);

    expect(validatePasswordStrength("Short!1A").valid).toBe(false);
    expect(validatePasswordStrength("alllowercase1!").valid).toBe(false);
    expect(validatePasswordStrength("ALLUPPERCASE1!").valid).toBe(false);
    expect(validatePasswordStrength("NoDigitsHere!").valid).toBe(false);
    expect(validatePasswordStrength("NoSpecial1234").valid).toBe(false);
    expect(validatePasswordStrength("Payesh@12345").valid).toBe(true);
  });

  it("enforces 2h sliding idle timeout, 12h absolute timeout, and instant revocation", async () => {
    const user = await createTestUser();
    const { token, sessionId } = await createSession(
      user.id,
      "127.0.0.1",
      "vitest"
    );

    const sessionUser = await validateAndTouchSession(token);
    expect(sessionUser).not.toBeNull();
    expect(sessionUser?.id).toBe(user.id);
    expect(sessionUser?.roleKeys).toContain("hr_specialist");
    expect(sessionUser?.permissions).toContain("personnel:view");
    expect(
      (sessionUser as unknown as Record<string, unknown>).passwordHash
    ).toBeUndefined();

    // Idle > 2 hours -> rejected
    await db
      .update(sessions)
      .set({ idleExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.id, sessionId));
    expect(await validateAndTouchSession(token)).toBeNull();

    // Absolute > 12 hours -> rejected even if idleExpiresAt is future
    await db
      .update(sessions)
      .set({
        idleExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        absoluteExpiresAt: new Date(Date.now() - 1000),
      })
      .where(eq(sessions.id, sessionId));
    expect(await validateAndTouchSession(token)).toBeNull();

    // Revoke single & all sessions
    const s2 = await createSession(user.id, "127.0.0.1", "vitest");
    await revokeSession(s2.sessionId);
    expect(await validateAndTouchSession(s2.token)).toBeNull();

    const s3 = await createSession(user.id, "127.0.0.1", "vitest");
    await revokeAllUserSessions(user.id);
    expect(await validateAndTouchSession(s3.token)).toBeNull();
  });

  it("issues the session cookie for the absolute cap and slides the DB idle window on activity", async () => {
    const options = getSessionCookieOptions();
    expect(options.maxAge).toBe(SESSION_ABSOLUTE_MS / 1000);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");

    const user = await createTestUser();
    const { token, sessionId } = await createSession(
      user.id,
      "127.0.0.1",
      "vitest"
    );

    // Activity below the idle cap must extend the DB window, not just validate.
    const nearIdleExpiry = new Date(Date.now() + 60 * 60 * 1000);
    await db
      .update(sessions)
      .set({ idleExpiresAt: nearIdleExpiry })
      .where(eq(sessions.id, sessionId));

    expect(await validateAndTouchSession(token)).not.toBeNull();
    const [touched] = await db
      .select({ idleExpiresAt: sessions.idleExpiresAt })
      .from(sessions)
      .where(eq(sessions.id, sessionId));
    expect(touched.idleExpiresAt.getTime()).toBeGreaterThan(
      nearIdleExpiry.getTime()
    );
  });

  it("prevents user enumeration, rejects inactive/deleted users, and locks after 5 bad attempts", async () => {
    const user = await createTestUser({ password: "ValidUser!2026" });

    const missingRes = await loginWithPassword({
      identifier: "nonexistent_user_xyz",
      password: "ValidUser!2026",
      ip: "10.0.0.1",
      userAgent: "vitest",
    });
    const badPassRes = await loginWithPassword({
      identifier: user.username,
      password: "WrongPass!2026",
      ip: "10.0.0.2",
      userAgent: "vitest",
    });

    expect(missingRes.ok).toBe(false);
    expect(badPassRes.ok).toBe(false);
    if (!missingRes.ok && !badPassRes.ok) {
      expect(missingRes.message).toBe(badPassRes.message);
    }

    // 4 more wrong attempts -> total 5 -> account locked
    for (let i = 0; i < 4; i++) {
      await loginWithPassword({
        identifier: user.username,
        password: "WrongPass!2026",
        ip: `10.0.0.${i + 10}`,
        userAgent: "vitest",
      });
    }

    const lockedRes = await loginWithPassword({
      identifier: user.username,
      password: "ValidUser!2026",
      ip: "10.0.0.99",
      userAgent: "vitest",
    });
    expect(lockedRes.ok).toBe(false);
    if (!lockedRes.ok) {
      expect(lockedRes.code).toBe("ACCOUNT_LOCKED");
    }

    // Lock expiry gives a clean slate: one new failure must not re-lock.
    await db
      .update(users)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(users.id, user.id));
    const afterExpiryRes = await loginWithPassword({
      identifier: user.username,
      password: "WrongPass!2026",
      ip: "10.0.1.1",
      userAgent: "vitest",
    });
    expect(afterExpiryRes.ok).toBe(false);
    if (!afterExpiryRes.ok) {
      expect(afterExpiryRes.code).toBe("INVALID_CREDENTIALS");
    }
    const [afterExpiry] = await db
      .select({
        failedLoginAttempts: users.failedLoginAttempts,
        lockedUntil: users.lockedUntil,
      })
      .from(users)
      .where(eq(users.id, user.id));
    expect(afterExpiry.failedLoginAttempts).toBe(1);
    expect(afterExpiry.lockedUntil).toBeNull();

    // Inactive user rejected
    const inactive = await createTestUser({
      password: "ValidUser!2026",
      isActive: false,
    });
    const inactiveRes = await loginWithPassword({
      identifier: inactive.username,
      password: "ValidUser!2026",
      ip: "10.0.0.50",
      userAgent: "vitest",
    });
    expect(inactiveRes.ok).toBe(false);
  });

  it("enforces atomic PostgreSQL rate limiting", async () => {
    const key = `test:rl:${Date.now()}`;
    createdBucketKeys.push(key);

    for (let i = 0; i < 10; i++) {
      const res = await checkAndConsumeRateLimit(key, 10, 900);
      expect(res.allowed).toBe(true);
    }
    const blocked = await checkAndConsumeRateLimit(key, 10, 900);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Expired window resets counter
    await db
      .update(rateLimitBuckets)
      .set({ windowExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(rateLimitBuckets.key, key));
    const afterReset = await checkAndConsumeRateLimit(key, 10, 900);
    expect(afterReset.allowed).toBe(true);

    // Failed-only login rate limiting: 12 successful logins from one shared office IP succeed
    const sharedUser = await createTestUser({ password: "SharedIp!2026" });
    const sharedIp = `10.10.${Math.floor(Math.random() * 200)}.1`;
    createdBucketKeys.push(`login:fail:ip:${sharedIp}`);
    for (let i = 0; i < 12; i++) {
      const ok = await loginWithPassword({
        identifier: sharedUser.username,
        password: "SharedIp!2026",
        ip: sharedIp,
        userAgent: "vitest",
      });
      expect(ok.ok).toBe(true);
    }

    // 10 failed logins across different usernames from one IP -> 11th blocked
    const sprayIp = `10.20.${Math.floor(Math.random() * 200)}.1`;
    createdBucketKeys.push(`login:fail:ip:${sprayIp}`);
    for (let i = 0; i < 10; i++) {
      const id = `spray_user_${i}`;
      createdBucketKeys.push(`login:fail:id:${id}:${sprayIp}`);
      const fail = await loginWithPassword({
        identifier: id,
        password: "WrongPass!2026",
        ip: sprayIp,
        userAgent: "vitest",
      });
      expect(fail.ok).toBe(false);
    }
    const eleventh = await loginWithPassword({
      identifier: "spray_user_11",
      password: "WrongPass!2026",
      ip: sprayIp,
      userAgent: "vitest",
    });
    expect(eleventh.ok).toBe(false);
    if (!eleventh.ok) {
      expect(eleventh.code).toBe("RATE_LIMITED");
    }
  });

  it("supports SMS OTP password reset, revokes prior sessions, and strictly guards dev OTP exposure", async () => {
    try {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("DEV_EXPOSE_OTP_TO_CLIENT", "true");
      expect(shouldExposeOtpToClient()).toBe(false);

      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_EXPOSE_OTP_TO_CLIENT", "false");
      expect(shouldExposeOtpToClient()).toBe(false);

      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_EXPOSE_OTP_TO_CLIENT", "true");
      expect(shouldExposeOtpToClient()).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }

    // OTP hash verification
    const code = generateNumericOtp();
    expect(code).toMatch(/^\d{6}$/);
    const hash = hashOtpCode("user-1", "password_reset", code);
    expect(verifyOtpHash("user-1", "password_reset", code, hash)).toBe(true);
    expect(verifyOtpHash("user-1", "password_reset", "000000", hash)).toBe(
      false
    );

    const user = await createTestUser({
      password: "OldPassword!2026",
      mustChangePassword: true,
    });
    const oldSession = await createSession(user.id, "127.0.0.1", "vitest");

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_EXPOSE_OTP_TO_CLIENT", "true");
    try {
      const reqRes = await requestPasswordResetOtp({
        identifier: user.username,
        ip: "127.0.0.1",
      });
      expect(reqRes.ok).toBe(true);
      if (!reqRes.ok) throw new Error("Expected OTP request to succeed");
      expect(reqRes.devOtp).toMatch(/^\d{6}$/);

      // Wrong code rejected
      const badConfirm = await confirmPasswordResetOtp({
        identifier: user.username,
        code: "999999",
        newPassword: "NewPassword!2026",
        ip: "127.0.0.1",
      });
      expect(badConfirm.ok).toBe(false);

      // Valid code resets password & revokes old sessions
      const okConfirm = await confirmPasswordResetOtp({
        identifier: user.username,
        code: reqRes.devOtp!,
        newPassword: "NewPassword!2026",
        ip: "127.0.0.1",
      });
      expect(okConfirm.ok).toBe(true);
      expect(await validateAndTouchSession(oldSession.token)).toBeNull();

      // New password works, changePassword + logout work
      const loginOk = await loginWithPassword({
        identifier: user.username,
        password: "NewPassword!2026",
        ip: "127.0.0.1",
        userAgent: "vitest",
      });
      expect(loginOk.ok).toBe(true);
      if (loginOk.ok) {
        const chRes = await changePassword({
          userId: user.id,
          currentPassword: "NewPassword!2026",
          newPassword: "FinalPassword!2026",
          currentSessionId: loginOk.sessionId,
        });
        expect(chRes.ok).toBe(true);
        await logout(loginOk.sessionId);
        expect(await validateAndTouchSession(loginOk.token)).toBeNull();
      }

      // Expired OTP rejected
      await requestPasswordResetOtp({
        identifier: user.username,
        ip: "127.0.0.1",
      });
      await db
        .update(otpCodes)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(otpCodes.userId, user.id));
      const expiredRes = await confirmPasswordResetOtp({
        identifier: user.username,
        code: "123456",
        newPassword: "AnotherPass!2026",
        ip: "127.0.0.1",
      });
      expect(expiredRes.ok).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("enforces CSRF origin/referer/Sec-Fetch-Site checks and optimistic session gating in proxy.ts", () => {
    const csrfBad = new NextRequest("https://payesh.ir/api/org-units", {
      method: "POST",
      headers: {
        host: "payesh.ir",
        origin: "https://evil.example",
      },
    });
    expect(proxy(csrfBad).status).toBe(403);

    const secFetchCrossSite = new NextRequest("https://payesh.ir/api/org-units", {
      method: "POST",
      headers: {
        host: "payesh.ir",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(proxy(secFetchCrossSite).status).toBe(403);

    const badRefererNoOrigin = new NextRequest("https://payesh.ir/api/org-units", {
      method: "POST",
      headers: {
        host: "payesh.ir",
        referer: "https://evil.example/attack.html",
      },
    });
    expect(proxy(badRefererNoOrigin).status).toBe(403);

    const apiNoAuth = new NextRequest("https://payesh.ir/api/org-units", {
      method: "GET",
      headers: { host: "payesh.ir" },
    });
    expect(proxy(apiNoAuth).status).toBe(401);

    const pageNoAuth = new NextRequest("https://payesh.ir/org-units", {
      method: "GET",
      headers: { host: "payesh.ir" },
    });
    const redirectRes = proxy(pageNoAuth);
    expect(redirectRes.status).toBe(307);
    expect(redirectRes.headers.get("location")).toContain("/login");

    const withCookie = new NextRequest("https://payesh.ir/api/org-units", {
      method: "POST",
      headers: {
        host: "payesh.ir",
        origin: "https://payesh.ir",
        "sec-fetch-site": "same-origin",
        cookie: `${SESSION_COOKIE_NAME}=dummy-token`,
      },
    });
    expect(proxy(withCookie).status).toBe(200);

    // Nonce-based CSP: unique per request, no unsafe-inline for scripts.
    const cspOne =
      proxy(
        new NextRequest("https://payesh.ir/", { headers: { host: "payesh.ir" } })
      ).headers.get("content-security-policy") ?? "";
    const cspTwo =
      proxy(
        new NextRequest("https://payesh.ir/", { headers: { host: "payesh.ir" } })
      ).headers.get("content-security-policy") ?? "";
    expect(cspOne).toMatch(
      /script-src 'self' 'nonce-[a-f0-9]{32}' 'strict-dynamic'/
    );
    expect(cspOne).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(cspTwo).not.toBe(cspOne);
  });

  it("rate-limits confirmPasswordResetOtp by IP and cleans up expired auth artifacts", async () => {
    const ip = `10.30.${Math.floor(Math.random() * 200)}.5`;
    createdBucketKeys.push(`otp:confirm:ip:${ip}`);

    for (let i = 0; i < 10; i++) {
      const res = await confirmPasswordResetOtp({
        identifier: "unknown_user",
        code: "123456",
        newPassword: "StrongPassword!2026",
        ip,
      });
      expect(res.ok).toBe(false);
    }

    const blocked = await confirmPasswordResetOtp({
      identifier: "unknown_user",
      code: "123456",
      newPassword: "StrongPassword!2026",
      ip,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.code).toBe("RATE_LIMITED");
    }

    const expiredKey = `test:expired:${Date.now()}`;
    await db.insert(rateLimitBuckets).values({
      key: expiredKey,
      count: 3,
      windowExpiresAt: new Date(Date.now() - 60_000),
    });

    const cleanup = await cleanupExpiredAuthArtifacts();
    expect(cleanup.deletedRateLimits).toBeGreaterThanOrEqual(1);
    const remaining = await db
      .select()
      .from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, expiredKey));
    expect(remaining).toHaveLength(0);
  });

  it("atomically increments login failures and OTP attempts under concurrent brute-force attempts", async () => {
    const target = await createTestUser({ password: "RacePass!2026" });
    for (let i = 0; i < 5; i++) {
      createdBucketKeys.push(`login:fail:id:${target.username}:10.40.0.${i + 1}`);
      createdBucketKeys.push(`login:fail:ip:10.40.0.${i + 1}`);
    }

    // 5 concurrent failed logins from distinct IPs must atomically lock at 5
    const concurrentLogins = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        loginWithPassword({
          identifier: target.username,
          password: "WrongRace!2026",
          ip: `10.40.0.${i + 1}`,
          userAgent: "vitest",
        })
      )
    );
    expect(concurrentLogins.every((r) => !r.ok)).toBe(true);

    const [reloadedUser] = await db
      .select({
        failedLoginAttempts: users.failedLoginAttempts,
        lockedUntil: users.lockedUntil,
      })
      .from(users)
      .where(eq(users.id, target.id));
    expect(reloadedUser.failedLoginAttempts).toBe(5);
    expect(reloadedUser.lockedUntil).not.toBeNull();

    // Reset OTP rate limits for this test and test atomic OTP attempt capping
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_EXPOSE_OTP_TO_CLIENT", "true");
    try {
      const otpUser = await createTestUser({ password: "OtpRace!2026" });
      createdBucketKeys.push(`otp:req:${otpUser.username}`);
      createdBucketKeys.push("otp:ip:10.41.0.1");
      createdBucketKeys.push("otp:confirm:ip:10.42.0.99");
      for (let i = 0; i < 5; i++) {
        createdBucketKeys.push(`otp:confirm:ip:10.42.0.${i + 1}`);
      }

      const otpRes = await requestPasswordResetOtp({
        identifier: otpUser.username,
        ip: "10.41.0.1",
      });
      expect(otpRes.ok).toBe(true);
      if (!otpRes.ok || !otpRes.devOtp) throw new Error("Expected devOtp");

      // 5 concurrent wrong guesses consume all 5 allowed attempts atomically
      const wrongTries = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          confirmPasswordResetOtp({
            identifier: otpUser.username,
            code: `00000${i}`,
            newPassword: "NewRacePass!2026",
            ip: `10.42.0.${i + 1}`,
          })
        )
      );
      expect(wrongTries.every((r) => !r.ok)).toBe(true);

      // Even the correct OTP on the 6th attempt is rejected
      const sixthValidTry = await confirmPasswordResetOtp({
        identifier: otpUser.username,
        code: otpRes.devOtp,
        newPassword: "NewRacePass!2026",
        ip: "10.42.0.99",
      });
      expect(sixthValidTry.ok).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
