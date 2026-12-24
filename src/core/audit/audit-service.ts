import { and, count, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import type { SessionUser } from "@/core/auth/types";
import { db, type DbTransaction } from "@/core/db";
import { auditLogs, users } from "@/core/db/schema";
import { requirePermission } from "@/core/rbac/permissions";

export interface AuditEventInput {
  actorId?: string | null;
  action: string;
  module: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export interface AuditQueryFilters {
  module?: string;
  action?: string;
  actorId?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorUsername: string | null;
  action: string;
  module: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

/** Append an immutable audit event to audit_logs; pass a transaction to make it atomic with the change. */
export async function logAuditEvent(
  input: AuditEventInput,
  executor?: DbTransaction
): Promise<void> {
  const values = {
    actorId: input.actorId ?? null,
    action: input.action.slice(0, 64),
    module: input.module.slice(0, 64),
    entityId: input.entityId ? input.entityId.slice(0, 64) : null,
    metadata: input.metadata ?? null,
    ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
  };
  if (executor) {
    await executor.insert(auditLogs).values(values);
  } else {
    await db.insert(auditLogs).values(values);
  }
}

/** Query audit logs with pagination; requires admin:view_audit_logs. */
export async function queryAuditLogs(
  actor: SessionUser | null | undefined,
  filters: AuditQueryFilters = {}
): Promise<{
  items: AuditLogRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  requirePermission(actor, "admin:view_audit_logs");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conditions: SQL[] = [];
  if (filters.module) {
    conditions.push(eq(auditLogs.module, filters.module));
  }
  if (filters.action) {
    conditions.push(eq(auditLogs.action, filters.action));
  }
  if (filters.actorId) {
    conditions.push(eq(auditLogs.actorId, filters.actorId));
  }
  if (filters.from) {
    conditions.push(gte(auditLogs.createdAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(auditLogs.createdAt, filters.to));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRows, rows] = await Promise.all([
    db.select({ total: count() }).from(auditLogs).where(whereClause),
    db
      .select({
        id: auditLogs.id,
        actorId: auditLogs.actorId,
        actorName: users.fullName,
        actorUsername: users.username,
        action: auditLogs.action,
        module: auditLogs.module,
        entityId: auditLogs.entityId,
        metadata: auditLogs.metadata,
        ipAddress: auditLogs.ipAddress,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(whereClause)
      .orderBy(desc(auditLogs.createdAt))
      .limit(pageSize)
      .offset(offset),
  ]);

  return {
    items: rows,
    total: Number(countRows[0]?.total ?? 0),
    page,
    pageSize,
  };
}
