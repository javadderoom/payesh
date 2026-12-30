import { and, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { logAuditEvent } from "@/core/audit/audit-service";
import { db } from "@/core/db";
import { otpCodes, sessions, users } from "@/core/db/schema";
import { normalizeDigits } from "@/core/normalization";
import {
  hashPassword,
  validatePasswordStrength,
  verifyDummyPassword,
  verifyPassword,
} from "./password";
import { checkAndConsumeRateLimit, isRateLimited } from "./rate-limit";
import {
  createSession,
  loadUserAccess,
  revokeAllUserSessions,
  revokeSession,
  SESSION_COOKIE_NAME,
  validateAndTouchSession,
} from "./session";
import {
  generateNumericOtp,
  getSmsProvider,
  hashOtpCode,
  shouldExposeOtpToClient,
  verifyOtpHash,
} from "./sms-provider";
import type { AuthResult, SessionUser } from "./types";

const MAX_FAILED_LOGINS = 5;
const MAX_FAILED_PER_ID_IP = 5;
const MAX_FAILED_PER_IP = 10;
const LOGIN_RATE_WINDOW_SEC = 900; // 15 minutes
const ACCOUNT_LOCK_MS = 15 * 60 * 1000; // 15 minutes
const OTP_TTL_MS = 3 * 60 * 1000; // 3 minutes
const OTP_MAX_ATTEMPTS = 5;

const GENERIC_INVALID_LOGIN_MSG = "نام کاربری یا رمز عبور نادرست است.";
const GENERIC_OTP_SENT_MSG =
  "در صورت وجود حساب کاربری فعال، کد بازیابی به شماره همراه ثبت‌شده ارسال شد.";

/** Authenticate an internal district user with username or national_code + password. */
export async function loginWithPassword(input: {
  identifier: string;
  password: string;
  ip: string;
  userAgent: string;
}): Promise<AuthResult<{ user: SessionUser; token: string; sessionId: string }>> {
  const cleanId = normalizeDigits(input.identifier).trim().toLowerCase();
  if (!cleanId || !input.password) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: GENERIC_INVALID_LOGIN_MSG,
    };
  }

  const idLimitKey = `login:fail:id:${cleanId}:${input.ip}`;
  const ipLimitKey = `login:fail:ip:${input.ip}`;

  const [idLimit, ipLimit] = await Promise.all([
    isRateLimited(idLimitKey, MAX_FAILED_PER_ID_IP),
    isRateLimited(ipLimitKey, MAX_FAILED_PER_IP),
  ]);

  if (!idLimit.allowed || !ipLimit.allowed) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: "تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.",
      retryAfterSeconds: Math.max(
        idLimit.retryAfterSeconds,
        ipLimit.retryAfterSeconds
      ),
    };
  }

  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        or(eq(users.username, cleanId), eq(users.nationalCode, cleanId)),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  const user = rows[0];
  if (!user || !user.isActive) {
    await verifyDummyPassword(input.password);
    await Promise.all([
      checkAndConsumeRateLimit(idLimitKey, MAX_FAILED_PER_ID_IP, LOGIN_RATE_WINDOW_SEC),
      checkAndConsumeRateLimit(ipLimitKey, MAX_FAILED_PER_IP, LOGIN_RATE_WINDOW_SEC),
    ]);
    await logAuditEvent({
      actorId: user?.id ?? null,
      action: "auth.login_failed",
      module: "auth",
      metadata: { identifier: cleanId, reason: "invalid_or_inactive" },
      ipAddress: input.ip,
    });
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: GENERIC_INVALID_LOGIN_MSG,
    };
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    const retryAfterSeconds = Math.ceil(
      (user.lockedUntil.getTime() - now.getTime()) / 1000
    );
    return {
      ok: false,
      code: "ACCOUNT_LOCKED",
      message: "حساب کاربری به دلیل تلاش‌های ناموفق موقتاً قفل شده است.",
      retryAfterSeconds,
    };
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    await Promise.all([
      checkAndConsumeRateLimit(idLimitKey, MAX_FAILED_PER_ID_IP, LOGIN_RATE_WINDOW_SEC),
      checkAndConsumeRateLimit(ipLimitKey, MAX_FAILED_PER_IP, LOGIN_RATE_WINDOW_SEC),
    ]);
    const lockUntilDate = new Date(now.getTime() + ACCOUNT_LOCK_MS);
    const nextFailedAttempts = sql`CASE WHEN ${users.lockedUntil} IS NOT NULL AND ${users.lockedUntil} <= ${now} THEN 1 ELSE ${users.failedLoginAttempts} + 1 END`;
    const [updatedLock] = await db
      .update(users)
      .set({
        failedLoginAttempts: nextFailedAttempts,
        lockedUntil: sql`CASE WHEN (${nextFailedAttempts}) >= ${MAX_FAILED_LOGINS} THEN ${lockUntilDate.toISOString()}::timestamptz ELSE NULL END`,
        updatedAt: now,
      })
      .where(eq(users.id, user.id))
      .returning({
        failedLoginAttempts: users.failedLoginAttempts,
        lockedUntil: users.lockedUntil,
      });

    const nextFailed =
      updatedLock?.failedLoginAttempts ?? user.failedLoginAttempts + 1;
    const lockUntil = updatedLock?.lockedUntil ?? null;

    if (lockUntil) {
      await logAuditEvent({
        actorId: user.id,
        action: "auth.account_locked",
        module: "auth",
        entityId: user.id,
        metadata: { failedAttempts: nextFailed },
        ipAddress: input.ip,
      });
      return {
        ok: false,
        code: "ACCOUNT_LOCKED",
        message: "حساب کاربری به دلیل تلاش‌های ناموفق موقتاً قفل شده است.",
        retryAfterSeconds: ACCOUNT_LOCK_MS / 1000,
      };
    }

    await logAuditEvent({
      actorId: user.id,
      action: "auth.login_failed",
      module: "auth",
      entityId: user.id,
      metadata: { failedAttempts: nextFailed },
      ipAddress: input.ip,
    });

    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: GENERIC_INVALID_LOGIN_MSG,
    };
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil !== null) {
    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));
  }

  const [{ token, sessionId }, { roleKeys, permissions }] = await Promise.all([
    createSession(user.id, input.ip, input.userAgent),
    loadUserAccess(user.id),
  ]);

  await logAuditEvent({
    actorId: user.id,
    action: "auth.login_success",
    module: "auth",
    entityId: user.id,
    ipAddress: input.ip,
  });

  return {
    ok: true,
    token,
    sessionId,
    user: {
      id: user.id,
      username: user.username,
      nationalCode: user.nationalCode,
      mobile: user.mobile,
      fullName: user.fullName,
      mustChangePassword: user.mustChangePassword,
      roleKeys,
      permissions,
    },
  };
}

/** Issue a 6-digit password reset OTP via SmsProvider (3-minute expiry). */
export async function requestPasswordResetOtp(input: {
  identifier: string;
  ip: string;
}): Promise<AuthResult<{ message: string; devOtp?: string }>> {
  const cleanId = normalizeDigits(input.identifier).trim().toLowerCase();
  if (!cleanId) {
    return { ok: true, message: GENERIC_OTP_SENT_MSG };
  }

  const [idLimit, ipLimit] = await Promise.all([
    checkAndConsumeRateLimit(`otp:req:${cleanId}`, 5, 900),
    checkAndConsumeRateLimit(`otp:ip:${input.ip}`, 5, 900),
  ]);

  if (!idLimit.allowed || !ipLimit.allowed) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: "تعداد درخواست‌های کد بازیابی بیش از حد مجاز است.",
      retryAfterSeconds: Math.max(
        idLimit.retryAfterSeconds,
        ipLimit.retryAfterSeconds
      ),
    };
  }

  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        or(
          eq(users.username, cleanId),
          eq(users.nationalCode, cleanId),
          eq(users.mobile, cleanId)
        ),
        eq(users.isActive, true),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  const user = rows[0];
  if (!user) {
    // Equalize timing with the existing-user path so identifiers cannot be
    // enumerated by response time.
    await verifyDummyPassword("Payesh#DummyTimingEqualizer99");
    return { ok: true, message: GENERIC_OTP_SENT_MSG };
  }

  const now = new Date();
  const code = generateNumericOtp();
  const codeHash = hashOtpCode(user.id, "password_reset", code);

  await db.transaction(async (tx) => {
    await tx
      .update(otpCodes)
      .set({ consumedAt: now })
      .where(
        and(
          eq(otpCodes.userId, user.id),
          eq(otpCodes.purpose, "password_reset"),
          isNull(otpCodes.consumedAt)
        )
      );

    await tx.insert(otpCodes).values({
      userId: user.id,
      purpose: "password_reset",
      codeHash,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    });
  });

  await getSmsProvider().sendOtp({
    mobile: user.mobile,
    code,
    purpose: "password_reset",
  });

  await logAuditEvent({
    actorId: user.id,
    action: "auth.password_reset_request",
    module: "auth",
    entityId: user.id,
    ipAddress: input.ip,
  });

  return {
    ok: true,
    message: GENERIC_OTP_SENT_MSG,
    ...(shouldExposeOtpToClient() ? { devOtp: code } : {}),
  };
}

/** Verify an SMS OTP and set a new strong password, revoking all prior sessions. */
export async function confirmPasswordResetOtp(input: {
  identifier: string;
  code: string;
  newPassword: string;
  ip: string;
}): Promise<AuthResult> {
  const ipLimit = await checkAndConsumeRateLimit(
    `otp:confirm:ip:${input.ip}`,
    10,
    900
  );
  if (!ipLimit.allowed) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: "تعداد تلاش‌های تایید کد بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.",
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    };
  }

  const strength = validatePasswordStrength(input.newPassword);
  if (!strength.valid) {
    return {
      ok: false,
      code: "PASSWORD_WEAK",
      message: strength.errors[0] ?? "رمز عبور ضعیف است.",
    };
  }

  const cleanId = normalizeDigits(input.identifier).trim().toLowerCase();
  const cleanCode = normalizeDigits(input.code).trim();

  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        or(
          eq(users.username, cleanId),
          eq(users.nationalCode, cleanId),
          eq(users.mobile, cleanId)
        ),
        eq(users.isActive, true),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  const user = rows[0];
  if (!user) {
    await verifyDummyPassword("Payesh#DummyTimingEqualizer99");
    return {
      ok: false,
      code: "OTP_INVALID_OR_EXPIRED",
      message: "کد تایید نامعتبر یا منقضی شده است.",
    };
  }

  const now = new Date();
  // Atomically claim one attempt in PostgreSQL so parallel guesses cannot exceed OTP_MAX_ATTEMPTS.
  const claimedOtpRows = await db
    .update(otpCodes)
    .set({
      attempts: sql`${otpCodes.attempts} + 1`,
    })
    .where(
      and(
        eq(otpCodes.userId, user.id),
        eq(otpCodes.purpose, "password_reset"),
        isNull(otpCodes.consumedAt),
        gt(otpCodes.expiresAt, now),
        lt(otpCodes.attempts, OTP_MAX_ATTEMPTS)
      )
    )
    .returning();

  // Order defensively in case legacy pre-transaction duplicates exist.
  claimedOtpRows.sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
  const otpRecord = claimedOtpRows[0];
  if (!otpRecord) {
    return {
      ok: false,
      code: "OTP_INVALID_OR_EXPIRED",
      message: "کد تایید نامعتبر یا منقضی شده است.",
    };
  }

  const isMatch = verifyOtpHash(
    user.id,
    "password_reset",
    cleanCode,
    otpRecord.codeHash
  );

  if (!isMatch) {
    return {
      ok: false,
      code: "OTP_INVALID_OR_EXPIRED",
      message: "کد تایید نامعتبر یا منقضی شده است.",
    };
  }

  const newHash = await hashPassword(input.newPassword);

  const completed = await db.transaction(async (tx) => {
    const [consumed] = await tx
      .update(otpCodes)
      .set({ consumedAt: now })
      .where(
        and(
          eq(otpCodes.id, otpRecord.id),
          isNull(otpCodes.consumedAt),
          gt(otpCodes.expiresAt, now)
        )
      )
      .returning({ id: otpCodes.id });

    if (!consumed) {
      return false;
    }

    await tx
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    await tx
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));

    return true;
  });

  if (!completed) {
    return {
      ok: false,
      code: "OTP_INVALID_OR_EXPIRED",
      message: "کد تایید نامعتبر یا منقضی شده است.",
    };
  }

  await logAuditEvent({
    actorId: user.id,
    action: "auth.password_reset_complete",
    module: "auth",
    entityId: user.id,
    ipAddress: input.ip,
  });

  return { ok: true };
}

/** Change password for an authenticated user and revoke other sessions. */
export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  currentSessionId?: string;
}): Promise<AuthResult> {
  if (input.currentPassword === input.newPassword) {
    return {
      ok: false,
      code: "PASSWORD_WEAK",
      message: "رمز عبور جدید باید با رمز فعلی متفاوت باشد.",
    };
  }

  const strength = validatePasswordStrength(input.newPassword);
  if (!strength.valid) {
    return {
      ok: false,
      code: "PASSWORD_WEAK",
      message: strength.errors[0] ?? "رمز عبور ضعیف است.",
    };
  }

  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.id, input.userId), isNull(users.deletedAt)))
    .limit(1);

  const user = rows[0];
  if (!user || !user.isActive) {
    return {
      ok: false,
      code: "UNAUTHORIZED",
      message: "دسترسی غیرمجاز.",
    };
  }

  const currentValid = await verifyPassword(
    user.passwordHash,
    input.currentPassword
  );
  if (!currentValid) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "رمز عبور فعلی نادرست است.",
    };
  }

  const newHash = await hashPassword(input.newPassword);
  const now = new Date();

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      mustChangePassword: false,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  if (input.currentSessionId) {
    await db
      .update(sessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(sessions.userId, user.id),
          ne(sessions.id, input.currentSessionId),
          isNull(sessions.revokedAt)
        )
      );
  } else {
    await revokeAllUserSessions(user.id);
  }

  await logAuditEvent({
    actorId: user.id,
    action: "auth.password_change",
    module: "auth",
    entityId: user.id,
  });

  return { ok: true };
}

/** Revoke the given session on logout. */
export async function logout(
  sessionId: string,
  actorId?: string,
  ipAddress?: string
): Promise<void> {
  await revokeSession(sessionId);
  if (actorId) {
    await logAuditEvent({
      actorId,
      action: "auth.logout",
      module: "auth",
      entityId: actorId,
      ipAddress,
    });
  }
}

/** Read session cookie from Next.js request context and return validated SessionUser. */
export async function getCurrentUser(): Promise<
  (SessionUser & { sessionId: string }) | null
> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return validateAndTouchSession(token);
}
