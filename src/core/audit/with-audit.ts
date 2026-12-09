import { db, type DbTransaction } from "@/core/db";
import { logAuditEvent, type AuditEventInput } from "./audit-service";

/**
 * Run a mutation in one transaction and append its audit event atomically:
 * the audit row commits with the change or not at all.
 * Return null from `toEvent` to skip auditing.
 */
export async function withAudit<T>(
  run: (tx: DbTransaction) => Promise<T>,
  toEvent: (result: T) => AuditEventInput | null
): Promise<T> {
  return db.transaction(async (tx) => {
    const result = await run(tx);
    const event = toEvent(result);
    if (event) {
      await logAuditEvent(event, tx);
    }
    return result;
  });
}
