import { and, count, desc, eq, isNull, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { pickColumns } from "@/core/db/projection";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
} from "@/core/db/schema";
import { NotFoundError, requirePermission } from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import {
  ASSIGNMENT_SELECTABLE_COLUMNS,
  ASSIGNMENT_SUMMARY_FIELDS,
  resolveAssignmentRoleSpec,
  validateAssignmentHoursAndDates,
  type ListAssignmentsFilters,
} from "./assignment-shared";
import { parseOrThrow } from "./internal";
import { createAssignmentSchema, updateAssignmentSchema } from "./validators";

const RESERVED_TRANSFER_KEYS = [
  "transferFromAssignmentId",
  "transferFromOrgUnitId",
  "sourceDepletedStatus",
] as const;

function stripReservedTransferKeys(
  extraData: Record<string, unknown> | null | undefined
): Record<string, unknown> | null | undefined {
  if (!extraData) return extraData;
  const cleaned = Object.fromEntries(
    Object.entries(extraData).filter(
      ([key]) => !(RESERVED_TRANSFER_KEYS as readonly string[]).includes(key)
    )
  );
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

/** List assignments across personnel/org units with allowlisted projection. */
export async function listAssignments(
  actor: SessionUser | null | undefined,
  filters: ListAssignmentsFilters = {}
) {
  requirePermission(actor, "personnel:view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conditions: SQL[] = [];
  if (!filters.includeDeleted) {
    conditions.push(isNull(assignments.deletedAt));
  }
  if (filters.academicYearId) {
    conditions.push(eq(assignments.academicYearId, filters.academicYearId));
  }
  if (filters.personnelId) {
    conditions.push(eq(assignments.personnelId, filters.personnelId));
  }
  if (filters.orgUnitId) {
    conditions.push(eq(assignments.orgUnitId, filters.orgUnitId));
  }
  if (filters.roleType) {
    conditions.push(eq(assignments.roleType, filters.roleType));
  }
  if (filters.teachingDisciplineId) {
    conditions.push(
      eq(assignments.teachingDisciplineId, filters.teachingDisciplineId)
    );
  }
  if (filters.status) {
    conditions.push(eq(assignments.status, filters.status));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const projection = pickColumns(
    ASSIGNMENT_SELECTABLE_COLUMNS,
    filters.fields,
    ASSIGNMENT_SUMMARY_FIELDS
  );

  const [countRows, items] = await Promise.all([
    db.select({ total: count() }).from(assignments).where(whereClause),
    db
      .select(projection)
      .from(assignments)
      .where(whereClause)
      .orderBy(desc(assignments.createdAt))
      .limit(pageSize)
      .offset(offset),
  ]);

  return {
    items: items as unknown as Array<
      Partial<typeof assignments.$inferSelect> & { id: string }
    >,
    total: Number(countRows[0]?.total ?? 0),
    page,
    pageSize,
  };
}

/** Create an assignment supporting dual/concurrent roles and schools in the same year. */
export async function createAssignment(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createAssignmentSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(createAssignmentSchema, input);

  validateAssignmentHoursAndDates({
    obligatedHours: data.obligatedHours,
    nonObligatedHours: data.nonObligatedHours,
    startDate: data.startDate,
    endDate: data.endDate,
  });

  const editedFields = Object.entries(input as Record<string, unknown>)
    .filter(([key, val]) => val !== undefined && key !== "extraData")
    .map(([key]) => key);

  const created = await withAudit(async (tx) => {
    const [year] = await tx
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, data.academicYearId))
      .limit(1);
    if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");

    const [person] = await tx
      .select({ id: personnel.id })
      .from(personnel)
      .where(and(eq(personnel.id, data.personnelId), isNull(personnel.deletedAt)))
      .limit(1);
    if (!person) throw new NotFoundError("پرونده پرسنلی یافت نشد.");

    const [unit] = await tx
      .select({ id: orgUnits.id })
      .from(orgUnits)
      .where(and(eq(orgUnits.id, data.orgUnitId), isNull(orgUnits.deletedAt)))
      .limit(1);
    if (!unit) throw new NotFoundError("واحد سازمانی یافت نشد.");

    const roleSpec = await resolveAssignmentRoleSpec(tx, {
      roleType: data.roleType,
      positionId: data.positionId,
      teachingDisciplineId: data.teachingDisciplineId,
    });

    const [row] = await tx
      .insert(assignments)
      .values({
        academicYearId: data.academicYearId,
        personnelId: data.personnelId,
        orgUnitId: data.orgUnitId,
        roleType: roleSpec.roleType,
        positionId: roleSpec.positionId,
        teachingDisciplineId: roleSpec.teachingDisciplineId,
        decreeNumber: data.decreeNumber ?? null,
        obligatedHours: data.obligatedHours.toFixed(2),
        nonObligatedHours: data.nonObligatedHours.toFixed(2),
        status: data.status,
        startDate: data.startDate ?? null,
        endDate: data.endDate ?? null,
        notes: data.notes ?? null,
        extraData: stripReservedTransferKeys(data.extraData) ?? null,
        sourceMeta: markManualOverrides(null, editedFields),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();

    return row;
  }, (row) => ({
    actorId: actor.id,
    action: "assignment.create",
    module: "personnel",
    entityId: row.id,
    metadata: {
      academicYearId: row.academicYearId,
      personnelId: row.personnelId,
      orgUnitId: row.orgUnitId,
      roleType: row.roleType,
      obligatedHours: row.obligatedHours,
      nonObligatedHours: row.nonObligatedHours,
    },
    ipAddress,
  }));

  return created;
}

/** Update an active assignment while preserving role/discipline and positive-hour invariants. */
export async function updateAssignment(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updateAssignmentSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(updateAssignmentSchema, input);

  const changedFields = Object.entries(data)
    .filter(([key, val]) => val !== undefined && key !== "extraData")
    .map(([key]) => key);

  const { updated } = await withAudit(async (tx) => {
    const [current] = await tx
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, id), isNull(assignments.deletedAt)))
      .for("update")
      .limit(1);
    if (!current) {
      throw new NotFoundError("ابلاغ مورد نظر یافت نشد.");
    }

    if (data.orgUnitId && data.orgUnitId !== current.orgUnitId) {
      const [unit] = await tx
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(and(eq(orgUnits.id, data.orgUnitId), isNull(orgUnits.deletedAt)))
        .limit(1);
      if (!unit) throw new NotFoundError("واحد سازمانی یافت نشد.");
    }

    const nextObligated =
      data.obligatedHours !== undefined
        ? data.obligatedHours
        : Number(current.obligatedHours);
    const nextNonObligated =
      data.nonObligatedHours !== undefined
        ? data.nonObligatedHours
        : Number(current.nonObligatedHours);
    const nextStart =
      data.startDate !== undefined ? data.startDate : current.startDate;
    const nextEnd = data.endDate !== undefined ? data.endDate : current.endDate;

    validateAssignmentHoursAndDates({
      obligatedHours: nextObligated,
      nonObligatedHours: nextNonObligated,
      startDate: nextStart,
      endDate: nextEnd,
    });

    const roleOrPositionChanged =
      (data.roleType !== undefined && data.roleType !== current.roleType) ||
      (data.positionId !== undefined && data.positionId !== current.positionId);

    const nextPositionId =
      data.positionId !== undefined
        ? data.positionId
        : data.roleType !== undefined && data.roleType !== current.roleType
          ? null
          : current.positionId;

    const roleSpec = await resolveAssignmentRoleSpec(tx, {
      roleType: data.roleType ?? current.roleType,
      positionId: nextPositionId,
      teachingDisciplineId:
        data.teachingDisciplineId !== undefined
          ? data.teachingDisciplineId
          : current.teachingDisciplineId,
      allowClearInheritedDiscipline:
        data.teachingDisciplineId === undefined && roleOrPositionChanged,
    });

    const [saved] = await tx
      .update(assignments)
      .set({
        ...(data.orgUnitId !== undefined ? { orgUnitId: data.orgUnitId } : {}),
        roleType: roleSpec.roleType,
        positionId: roleSpec.positionId,
        teachingDisciplineId: roleSpec.teachingDisciplineId,
        ...(data.decreeNumber !== undefined
          ? { decreeNumber: data.decreeNumber }
          : {}),
        obligatedHours: nextObligated.toFixed(2),
        nonObligatedHours: nextNonObligated.toFixed(2),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
        ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.extraData !== undefined
          ? { extraData: stripReservedTransferKeys(data.extraData) ?? null }
          : {}),
        sourceMeta: markManualOverrides(current.sourceMeta, changedFields),
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(assignments.id, id))
      .returning();

    return { existing: current, updated: saved };
  }, ({ existing, updated }) => ({
    actorId: actor.id,
    action: "assignment.update",
    module: "personnel",
    entityId: updated.id,
    metadata: {
      changedFields,
      before: {
        obligatedHours: existing.obligatedHours,
        nonObligatedHours: existing.nonObligatedHours,
        status: existing.status,
      },
      after: {
        obligatedHours: updated.obligatedHours,
        nonObligatedHours: updated.nonObligatedHours,
        status: updated.status,
      },
    },
    ipAddress,
  }));

  return updated;
}

/** Soft-delete an assignment record. */
export async function softDeleteAssignment(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  await withAudit(async (tx) => {
    const [row] = await tx
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, id), isNull(assignments.deletedAt)))
      .for("update")
      .limit(1);
    if (!row) {
      throw new NotFoundError("ابلاغ مورد نظر یافت نشد.");
    }

    const now = new Date();
    await tx
      .update(assignments)
      .set({
        deletedAt: now,
        deletedBy: actor.id,
        updatedAt: now,
        updatedBy: actor.id,
      })
      .where(eq(assignments.id, id));

    return row;
  }, (row) => ({
    actorId: actor.id,
    action: "assignment.delete",
    module: "personnel",
    entityId: row.id,
    metadata: {
      personnelId: row.personnelId,
      orgUnitId: row.orgUnitId,
      roleType: row.roleType,
    },
    ipAddress,
  }));
}
