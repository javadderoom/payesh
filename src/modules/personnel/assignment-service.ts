import { and, count, desc, eq, isNull, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { pickColumns } from "@/core/db/projection";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import {
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import { parseOrThrow, type RoleType } from "./internal";
import { createAssignmentSchema, updateAssignmentSchema } from "./validators";

export const ASSIGNMENT_SELECTABLE_COLUMNS = {
  id: assignments.id,
  academicYearId: assignments.academicYearId,
  personnelId: assignments.personnelId,
  orgUnitId: assignments.orgUnitId,
  roleType: assignments.roleType,
  positionId: assignments.positionId,
  teachingDisciplineId: assignments.teachingDisciplineId,
  decreeNumber: assignments.decreeNumber,
  obligatedHours: assignments.obligatedHours,
  nonObligatedHours: assignments.nonObligatedHours,
  status: assignments.status,
  startDate: assignments.startDate,
  endDate: assignments.endDate,
  notes: assignments.notes,
  createdAt: assignments.createdAt,
  updatedAt: assignments.updatedAt,
} as const;

export type AssignmentField = keyof typeof ASSIGNMENT_SELECTABLE_COLUMNS;

export const ASSIGNMENT_SUMMARY_FIELDS: readonly AssignmentField[] = [
  "id",
  "academicYearId",
  "personnelId",
  "orgUnitId",
  "roleType",
  "positionId",
  "teachingDisciplineId",
  "obligatedHours",
  "nonObligatedHours",
  "status",
  "decreeNumber",
];

export interface ListAssignmentsFilters {
  academicYearId?: string;
  personnelId?: string;
  orgUnitId?: string;
  roleType?: RoleType;
  teachingDisciplineId?: string;
  status?: "active" | "transferred" | "ended";
  includeDeleted?: boolean;
  fields?: readonly AssignmentField[];
  page?: number;
  pageSize?: number;
}

async function resolveAssignmentRoleSpec(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: {
    roleType?: RoleType;
    positionId?: string | null;
    teachingDisciplineId?: string | null;
    allowClearInheritedDiscipline?: boolean;
  }
): Promise<{
  roleType: RoleType;
  positionId: string | null;
  teachingDisciplineId: string | null;
}> {
  let resolvedRoleType = input.roleType;
  let resolvedPositionId = input.positionId ?? null;
  let requiresDiscipline = resolvedRoleType === "teacher";

  if (resolvedPositionId) {
    const [pos] = await tx
      .select()
      .from(positionCatalog)
      .where(eq(positionCatalog.id, resolvedPositionId))
      .limit(1);
    if (!pos) {
      throw new NotFoundError("سمت انتخاب‌شده یافت نشد.");
    }
    resolvedRoleType = pos.roleType;
    requiresDiscipline = pos.requiresDiscipline;
  }

  if (!resolvedRoleType) {
    throw new ValidationError("تعیین سمت یا نوع نقش برای ابلاغ الزامی است.");
  }

  if (!resolvedPositionId) {
    const activeRolePositions = await tx
      .select()
      .from(positionCatalog)
      .where(
        and(
          eq(positionCatalog.roleType, resolvedRoleType),
          eq(positionCatalog.isActive, true)
        )
      );
    if (activeRolePositions.length === 1) {
      resolvedPositionId = activeRolePositions[0].id;
      requiresDiscipline = activeRolePositions[0].requiresDiscipline;
    }
  }

  let disciplineId = input.teachingDisciplineId ?? null;
  if (requiresDiscipline || resolvedRoleType === "teacher") {
    if (!disciplineId) {
      throw new ValidationError("برای ابلاغ تدریس، انتخاب رشته تدریس الزامی است.");
    }
  } else if (resolvedRoleType !== "other" && disciplineId !== null) {
    if (input.allowClearInheritedDiscipline) {
      disciplineId = null;
    } else {
      throw new ValidationError("برای سمت‌های غیرتدریسی نباید رشته تدریس ثبت شود.");
    }
  }

  if (disciplineId) {
    const [disc] = await tx
      .select({ id: teachingDisciplines.id })
      .from(teachingDisciplines)
      .where(eq(teachingDisciplines.id, disciplineId))
      .limit(1);
    if (!disc) {
      throw new NotFoundError("رشته تدریس انتخاب‌شده یافت نشد.");
    }
  }

  return {
    roleType: resolvedRoleType,
    positionId: resolvedPositionId,
    teachingDisciplineId: disciplineId,
  };
}

function validateAssignmentHoursAndDates(input: {
  obligatedHours: number;
  nonObligatedHours: number;
  startDate?: Date | null;
  endDate?: Date | null;
}): void {
  if (input.obligatedHours < 0 || input.nonObligatedHours < 0) {
    throw new ValidationError("ساعات موظف و غیرموظف نمی‌توانند منفی باشند.");
  }
  if (input.obligatedHours + input.nonObligatedHours <= 0) {
    throw new ValidationError(
      "مجموع ساعات موظف و غیرموظف ابلاغ باید بیشتر از صفر باشد."
    );
  }
  if (
    input.startDate &&
    input.endDate &&
    input.endDate.getTime() < input.startDate.getTime()
  ) {
    throw new ValidationError("تاریخ پایان ابلاغ نمی‌تواند قبل از تاریخ شروع باشد.");
  }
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

  const editedFields = Object.entries(data)
    .filter(([key, val]) => val !== undefined && key !== "extraData")
    .map(([key]) => key);

  const created = await db.transaction(async (tx) => {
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
        extraData: data.extraData ?? null,
        sourceMeta: markManualOverrides(null, editedFields),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();

    return row;
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "assignment.create",
    module: "personnel",
    entityId: created.id,
    metadata: {
      academicYearId: created.academicYearId,
      personnelId: created.personnelId,
      orgUnitId: created.orgUnitId,
      roleType: created.roleType,
      obligatedHours: created.obligatedHours,
      nonObligatedHours: created.nonObligatedHours,
    },
    ipAddress,
  });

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

  const { existing, updated } = await db.transaction(async (tx) => {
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
        ...(data.extraData !== undefined ? { extraData: data.extraData } : {}),
        sourceMeta: markManualOverrides(current.sourceMeta, changedFields),
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(assignments.id, id))
      .returning();

    return { existing: current, updated: saved };
  });

  await logAuditEvent({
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
  });

  return updated;
}

/** Soft-delete an assignment record. */
export async function softDeleteAssignment(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  const existing = await db.transaction(async (tx) => {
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
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "assignment.delete",
    module: "personnel",
    entityId: id,
    metadata: {
      personnelId: existing.personnelId,
      orgUnitId: existing.orgUnitId,
      roleType: existing.roleType,
    },
    ipAddress,
  });
}
