// Deletes expired sessions, OTPs and rate-limit buckets.
// Usage: npm run auth:cleanup  (schedule daily via host cron or an OpenBot routine)
async function main() {
  try {
    process.loadEnvFile?.(".env");
  } catch {
    // DATABASE_URL may come from the environment
  }

  // Import after the env is loaded: the DB module builds its pool on import.
  const { cleanupExpiredAuthArtifacts } = await import(
    "../src/core/auth/session"
  );
  const { pool } = await import("../src/core/db");

  const result = await cleanupExpiredAuthArtifacts();
  console.log(
    `Cleaned: ${result.deletedSessions} sessions, ${result.deletedOtps} OTPs, ${result.deletedRateLimits} rate-limit buckets`
  );
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
