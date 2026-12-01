import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/core/db";
import { roles, sessions, userRoles, users } from "@/core/db/schema";
import type { SessionUser } from "./types";

export const SESSION_COOKIE_NAME = "payesh_session";
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // 2 hours
export const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000; // 12 hours
const TOUCH_THROTTLE_MS = 5 * 60 * 1000; // avoid DB write on parallel requests within 5m

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function getSessionCookieOptions(maxAgeSeconds = SESSION_IDLE_MS / 1000) {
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

/** Validate a session token, slide the 2-hour idle window, and return SessionUser. */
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
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.idleExpiresAt, now),
        gt(sessions.absoluteExpiresAt, now),
        eq(users.isActive, true),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const remainingIdleMs = row.idleExpiresAt.getTime() - now.getTime();
  if (remainingIdleMs < SESSION_IDLE_MS - TOUCH_THROTTLE_MS) {
    const nextIdleMs = Math.min(
      now.getTime() + SESSION_IDLE_MS,
      row.absoluteExpiresAt.getTime()
    );
    await db
      .update(sessions)
      .set({ idleExpiresAt: new Date(nextIdleMs) })
      .where(eq(sessions.id, row.sessionId));
  }

  const { roleKeys, permissions } = await loadUserAccess(row.userId);

  return {
    sessionId: row.sessionId,
    id: row.userId,
    username: row.username,
    nationalCode: row.nationalCode,
    mobile: row.mobile,
    fullName: row.fullName,
    mustChangePassword: row.mustChangePassword,
    roleKeys,
    permissions,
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
