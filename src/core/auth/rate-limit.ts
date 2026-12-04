import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/core/db";
import { rateLimitBuckets } from "@/core/db/schema";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Check whether a rate-limit bucket is currently exhausted without incrementing it. */
export async function isRateLimited(
  key: string,
  maxAttempts: number
): Promise<RateLimitResult> {
  const rows = await db
    .select({
      count: rateLimitBuckets.count,
      retryAfter: sql<number>`GREATEST(1, CEIL(EXTRACT(EPOCH FROM (${rateLimitBuckets.windowExpiresAt} - NOW()))))::int`,
    })
    .from(rateLimitBuckets)
    .where(
      and(
        eq(rateLimitBuckets.key, key),
        gt(rateLimitBuckets.windowExpiresAt, sql`NOW()`)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
  }

  const allowed = row.count < maxAttempts;
  return {
    allowed,
    remaining: Math.max(0, maxAttempts - row.count),
    retryAfterSeconds: allowed ? 0 : row.retryAfter,
  };
}

/** Atomically increment and evaluate a PostgreSQL-backed rate-limit bucket. */
export async function checkAndConsumeRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const rows = await db
    .insert(rateLimitBuckets)
    .values({
      key,
      count: 1,
      windowExpiresAt: sql`NOW() + (${windowSeconds} * INTERVAL '1 second')`,
    })
    .onConflictDoUpdate({
      target: rateLimitBuckets.key,
      set: {
        count: sql`CASE
          WHEN ${rateLimitBuckets.windowExpiresAt} <= NOW() THEN 1
          ELSE ${rateLimitBuckets.count} + 1
        END`,
        windowExpiresAt: sql`CASE
          WHEN ${rateLimitBuckets.windowExpiresAt} <= NOW()
            THEN NOW() + (${windowSeconds} * INTERVAL '1 second')
          ELSE ${rateLimitBuckets.windowExpiresAt}
        END`,
      },
    })
    .returning({
      count: rateLimitBuckets.count,
      retryAfter: sql<number>`GREATEST(1, CEIL(EXTRACT(EPOCH FROM (${rateLimitBuckets.windowExpiresAt} - NOW()))))::int`,
    });

  const row = rows[0];
  const count = row?.count ?? 1;
  const retryAfterSeconds = row?.retryAfter ?? windowSeconds;
  const allowed = count <= maxAttempts;

  return {
    allowed,
    remaining: Math.max(0, maxAttempts - count),
    retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
  };
}
