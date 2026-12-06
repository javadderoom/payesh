import { ConflictError } from "@/core/rbac/permissions";

/** Check whether a database error (or its Drizzle cause) matches a PostgreSQL SQLSTATE code. */
export function isPgErrorCode(err: unknown, code: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const direct = (err as { code?: unknown }).code;
  if (direct === code) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    typeof cause === "object" &&
    cause !== null &&
    (cause as { code?: unknown }).code === code
  );
}

/** Convert PostgreSQL unique-constraint violations (23505) into domain ConflictError (409). */
export function rethrowUniqueConflict(err: unknown, message: string): never {
  if (isPgErrorCode(err, "23505")) {
    throw new ConflictError(message);
  }
  throw err;
}
