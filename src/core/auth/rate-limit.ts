import { sql } from "drizzle-orm";
import { db } from "@/core/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Atomically increment and evaluate a PostgreSQL-backed rate-limit bucket. */
export async function checkAndConsumeRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const result = await db.execute<{
    count: number;
    retry_after: number;
  }>(sql`
    INSERT INTO rate_limit_buckets (key, count, window_expires_at)
    VALUES (${key}, 1, NOW() + (${windowSeconds} * INTERVAL '1 second'))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limit_buckets.window_expires_at <= NOW() THEN 1
        ELSE rate_limit_buckets.count + 1
      END,
      window_expires_at = CASE
        WHEN rate_limit_buckets.window_expires_at <= NOW()
          THEN NOW() + (${windowSeconds} * INTERVAL '1 second')
        ELSE rate_limit_buckets.window_expires_at
      END
    RETURNING
      count,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_expires_at - NOW()))))::int AS retry_after
  `);

  const row = result.rows[0];
  const count = Number(row?.count ?? 1);
  const retryAfterSeconds = Number(row?.retry_after ?? windowSeconds);
  const allowed = count <= maxAttempts;

  return {
    allowed,
    remaining: Math.max(0, maxAttempts - count),
    retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
  };
}
