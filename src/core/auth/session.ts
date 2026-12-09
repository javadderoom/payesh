import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { db } from "@/core/db";
import {
  otpCodes,
  rateLimitBuckets,
  roles,
  sessions,
  userRoles,
  users,
} from "@/core/db/schema";
import type { SessionUser } from "./types";

export const SESSION_COOKIE_NAME = "payesh_session";
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // 2 hours
export const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000; // 12 hours
const TOUCH_THROTTLE_MS = 5 * 60 * 1000; // avoid DB write on parallel requests within 5m

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Cookie lifetime matches the absolute session cap; the 2h sliding idle
 * window is enforced server-side by `sessions.idle_expires_at`. A shorter
 * cookie would log active users out even while the DB session is valid.
 */
export function getSessionCookieOptions(
  maxAgeSeconds = SESSION_ABSOLUTE_MS / 1000
) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** Create a new server-backed session and return the raw cookie token (stored hashed). */
export async function createSession(
  userId: string,
  ipAddress: string,
  userAgent: string
): Promise<{ token: string; sessionId: string }> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const idleExpiresAt = new Date(now + SESSION_IDLE_MS);
  const absoluteExpiresAt = new Date(now + SESSION_ABSOLUTE_MS);

  const [created] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash,
      ipAddress: ipAddress.slice(0, 64),
      userAgent,
      idleExpiresAt,
      absoluteExpiresAt,
    })
    .returning({ id: sessions.id });

  return { token, sessionId: created.id };
}

/** Load roles and deduplicated permissions for a user. */
export async function loadUserAccess(
  userId: string
): Promise<{ roleKeys: string[]; permissions: string[] }> {
  const rows = await db
    .select({
      key: roles.key,
      permissions: roles.permissions,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const roleKeys = rows.map((r) => r.key);
  const permSet = new Set<string>();
  for (const row of rows) {
    for (const perm of row.permissions) {
      permSet.add(perm);
    }
  }
  return { roleKeys, permissions: Array.from(permSet) };
}

/** Validate a session token + load roles/permissions in a single DB query, and slide 2h idle window. */
export async function validateAndTouchSession(
  token: string
): Promise<(SessionUser & { sessionId: string }) | null> {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      idleExpiresAt: sessions.idleExpiresAt,
      absoluteExpiresAt: sessions.absoluteExpiresAt,
      userId: users.id,
      username: users.username,
      nationalCode: users.nationalCode,
      mobile: users.mobile,
      fullName: users.fullName,
      mustChangePassword: users.mustChangePassword,
      roleKey: roles.key,
      rolePermissions: roles.permissions,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(userRoles, eq(users.id, userRoles.userId))
    .leftJoin(roles, eq(userRoles.roleId, roles.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.idleExpiresAt, now),
        gt(sessions.absoluteExpiresAt, now),
        eq(users.isActive, true),
        isNull(users.deletedAt)
      )
    );

  const first = rows[0];
  if (!first) return null;

  const remainingIdleMs = first.idleExpiresAt.getTime() - now.getTime();
  if (remainingIdleMs < SESSION_IDLE_MS - TOUCH_THROTTLE_MS) {
    const nextIdleMs = Math.min(
      now.getTime() + SESSION_IDLE_MS,
      first.absoluteExpiresAt.getTime()
    );
    await db
      .update(sessions)
      .set({ idleExpiresAt: new Date(nextIdleMs) })
      .where(eq(sessions.id, first.sessionId));
  }

  const roleKeySet = new Set<string>();
  const permSet = new Set<string>();
  for (const row of rows) {
    if (row.roleKey) roleKeySet.add(row.roleKey);
    if (row.rolePermissions) {
      for (const perm of row.rolePermissions) {
        permSet.add(perm);
      }
    }
  }

  return {
    sessionId: first.sessionId,
    id: first.userId,
    username: first.username,
    nationalCode: first.nationalCode,
    mobile: first.mobile,
    fullName: first.fullName,
    mustChangePassword: first.mustChangePassword,
    roleKeys: Array.from(roleKeySet),
    permissions: Array.from(permSet),
  };
}

/** Immediately revoke a single session. */
export async function revokeSession(sessionId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

/** Immediately revoke all active sessions for a user. */
export async function revokeAllUserSessions(userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

/** Remove expired rate-limit buckets, stale OTPs (>24h), and old expired/revoked sessions (>7d). */
export async function cleanupExpiredAuthArtifacts(): Promise<{
  deletedRateLimits: number;
  deletedOtps: number;
  deletedSessions: number;
}> {
  const now = new Date();
  const otpCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sessionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [deletedRl, deletedOtps, deletedSessions] = await Promise.all([
    db
      .delete(rateLimitBuckets)
      .where(lt(rateLimitBuckets.windowExpiresAt, now))
      .returning({ key: rateLimitBuckets.key }),
    db
      .delete(otpCodes)
      .where(
        or(
          lt(otpCodes.expiresAt, otpCutoff),
          and(isNotNull(otpCodes.consumedAt), lt(otpCodes.consumedAt, otpCutoff))
        )
      )
      .returning({ id: otpCodes.id }),
    db
      .delete(sessions)
      .where(
        or(
          lt(sessions.absoluteExpiresAt, sessionCutoff),
          lt(sessions.idleExpiresAt, sessionCutoff),
          and(isNotNull(sessions.revokedAt), lt(sessions.revokedAt, sessionCutoff))
        )
      )
      .returning({ id: sessions.id }),
  ]);

  return {
    deletedRateLimits: deletedRl.length,
    deletedOtps: deletedOtps.length,
    deletedSessions: deletedSessions.length,
  };
}
