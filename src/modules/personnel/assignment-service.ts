import { and, count, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import { z } from "zod";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db, type DbTransaction } from "@/core/db";
import { pickColumns } from "@/core/db/projection";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import type { AssignmentStatus } from "@/core/domain-constants";
import {
  ConflictError,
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
  status?: AssignmentStatus;
  includeDeleted?: boolean;
  fields?: readonly AssignmentField[];
  page?: number;
  pageSize?: number;
}

async function resolveAssignmentRoleSpec(
  tx: DbTransaction,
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
        extraData: data.extraData ?? null,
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
        ...(data.extraData !== undefined ? { extraData: data.extraData } : {}),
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

const promoteDraftsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid("شناسه ابلاغ نامعتبر است."),
        decreeNumber: z.string().trim().max(64).optional().nullable(),
      })
    )
    .min(1, "حداقل یک پیش‌نویس برای نهایی‌سازی انتخاب کنید.")
    .max(200),
});

/** Atomically promote one or more draft assignments to active status. */
export async function promoteDraftAssignments(
  actor: SessionUser | null | undefined,
  input: z.input<typeof promoteDraftsSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(promoteDraftsSchema, input);

  const uniqueMap = new Map<string, string | null | undefined>();
  for (const item of data.items) {
    uniqueMap.set(item.id, item.decreeNumber);
  }
  const ids = Array.from(uniqueMap.keys());

  return withAudit(
    async (tx) => {
      const rows = await tx
        .select()
        .from(assignments)
        .where(and(inArray(assignments.id, ids), isNull(assignments.deletedAt)))
        .for("update");

      if (rows.length !== ids.length) {
        throw new NotFoundError("یک یا چند پیش‌نویس انتخاب‌شده یافت نشد.");
      }
      const nonDraft = rows.find((row) => row.status !== "draft");
      if (nonDraft) {
        throw new ConflictError(
          "فقط ابلاغ‌های با وضعیت «پیش‌نویس» قابل نهایی‌سازی هستند."
        );
      }

      const now = new Date();
      const updatedRows = [];
      for (const row of rows) {
        // Deferred transfer: decrement active source row atomically only upon promotion,
        // so creating or discarding draft transfers never corrupts official balances.
        const extra = (row.extraData ?? null) as Record<string, unknown> | null;
        const transferSourceId =
          typeof extra?.transferFromAssignmentId === "string"
            ? extra.transferFromAssignmentId
            : null;
        if (transferSourceId) {
          const [source] = await tx
            .select()
            .from(assignments)
            .where(
              and(
                eq(assignments.id, transferSourceId),
                isNull(assignments.deletedAt)
              )
            )
            .for("update")
            .limit(1);
          if (!source) {
            throw new ConflictError(
              "ابلاغ مبدأ این پیش‌نویس انتقال دیگر وجود ندارد؛ پیش‌نویس را بررسی یا حذف کنید."
            );
          }
          if (source.status !== "active") {
            throw new ConflictError(
              "ابلاغ مبدأ این پیش‌نویس انتقال دیگر فعال نیست؛ نمی‌توان انتقال را نهایی کرد."
            );
          }
          const movedHours = Number(row.obligatedHours);
          const sourceObligated = Number(source.obligatedHours);
          const sourceNonObligated = Number(source.nonObligatedHours);
          if (movedHours > sourceObligated) {
            throw new ConflictError(
              `ساعت باقی‌مانده در ابلاغ مبدأ (${sourceObligated}) کمتر از ساعت انتقال پیش‌نویس (${movedHours}) است.`
            );
          }
          const remainingObligated = Math.max(
            0,
            Math.round((sourceObligated - movedHours) * 100) / 100
          );
          const depletedStatus =
            extra?.sourceDepletedStatus === "ended" ? "ended" : "transferred";
          const nextSourceStatus =
            remainingObligated === 0 && sourceNonObligated === 0
              ? depletedStatus
              : source.status;

          await tx
            .update(assignments)
            .set({
              obligatedHours: remainingObligated.toFixed(2),
              status: nextSourceStatus,
              sourceMeta: markManualOverrides(source.sourceMeta, [
                "obligatedHours",
                ...(nextSourceStatus !== source.status ? ["status"] : []),
              ]),
              updatedAt: now,
              updatedBy: actor.id,
            })
            .where(eq(assignments.id, source.id));
        }

        const nextDecreeRaw = uniqueMap.get(row.id);
        const changedFields = ["status"];
        const decreePatch: { decreeNumber?: string | null } = {};
        if (nextDecreeRaw !== undefined) {
          const normalized = nextDecreeRaw ? nextDecreeRaw.trim() || null : null;
          if (normalized !== row.decreeNumber) {
            decreePatch.decreeNumber = normalized;
            changedFields.push("decreeNumber");
          }
        }
        const cleanedExtra = extra
          ? Object.fromEntries(
              Object.entries(extra).filter(
                ([k]) =>
                  k !== "transferFromAssignmentId" &&
                  k !== "transferFromOrgUnitId" &&
                  k !== "sourceDepletedStatus"
              )
            )
          : null;
        const [saved] = await tx
          .update(assignments)
          .set({
            status: "active",
            ...decreePatch,
            ...(transferSourceId
              ? {
                  extraData:
                    cleanedExtra && Object.keys(cleanedExtra).length > 0
                      ? cleanedExtra
                      : null,
                }
              : {}),
            sourceMeta: markManualOverrides(row.sourceMeta, changedFields),
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(assignments.id, row.id))
          .returning();
        updatedRows.push(saved);
      }
      return updatedRows;
    },
    (updatedRows) => ({
      actorId: actor.id,
      action: "assignment.promote",
      module: "personnel",
      metadata: {
        count: updatedRows.length,
        ids: updatedRows.map((row) => row.id),
      },
      ipAddress,
    })
  );
}

const transferAssignmentSchema = z.object({
  sourceAssignmentId: z.string().uuid("شناسه ابلاغ مبدأ نامعتبر است."),
  targetOrgUnitId: z.string().uuid("واحد سازمانی مقصد نامعتبر است."),
  roleType: z.enum([
    "principal",
    "vice_principal",
    "teacher",
    "counselor",
    "parvareshi_trainer",
    "admin_staff",
    "other",
  ]),
  positionId: z.string().uuid().optional().nullable(),
  teachingDisciplineId: z.string().uuid().optional().nullable(),
  obligatedHours: z.coerce.number().min(0).max(80),
  nonObligatedHours: z.coerce.number().min(0).max(80).optional().default(0),
  targetStatus: z.enum(["active", "draft"]).default("draft"),
  sourceDepletedStatus: z.enum(["transferred", "ended"]).default("transferred"),
  decreeNumber: z.string().trim().max(64).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

/**
 * Atomically move hours from an existing source assignment (e.g. a pool unit)
 * to a target school/unit. If source hours drop to zero, mark the source row
 * as transferred/ended instead of deleting it.
 */
export async function transferOrMoveAssignment(
  actor: SessionUser | null | undefined,
  input: z.input<typeof transferAssignmentSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(transferAssignmentSchema, input);

  validateAssignmentHoursAndDates({
    obligatedHours: data.obligatedHours,
    nonObligatedHours: data.nonObligatedHours,
  });

  if (data.obligatedHours <= 0) {
    throw new ValidationError("برای انتقال از ابلاغ مبدأ، ساعت موظف باید بیشتر از صفر باشد.");
  }

  return withAudit(
    async (tx) => {
      const [source] = await tx
        .select()
        .from(assignments)
        .where(
          and(
            eq(assignments.id, data.sourceAssignmentId),
            isNull(assignments.deletedAt)
          )
        )
        .for("update")
        .limit(1);
      if (!source) {
        throw new NotFoundError("ابلاغ مبدأ یافت نشد.");
      }
      if (source.status !== "active" && source.status !== "draft") {
        throw new ConflictError("فقط ابلاغ فعال یا پیش‌نویس قابل انتقال است.");
      }
      if (source.orgUnitId === data.targetOrgUnitId) {
        throw new ValidationError("واحد مقصد نمی‌تواند با واحد مبدأ یکسان باشد.");
      }

      const sourceObligated = Number(source.obligatedHours);
      const sourceNonObligated = Number(source.nonObligatedHours);
      const deferSourceDecrement =
        data.targetStatus === "draft" && source.status === "active";

      // Guard against over-promising the same active source row across multiple pending drafts.
      let reservedDraftHours = 0;
      if (deferSourceDecrement) {
        const pendingDrafts = await tx
          .select({
            obligatedHours: assignments.obligatedHours,
            extraData: assignments.extraData,
          })
          .from(assignments)
          .where(
            and(
              eq(assignments.academicYearId, source.academicYearId),
              eq(assignments.personnelId, source.personnelId),
              eq(assignments.status, "draft"),
              isNull(assignments.deletedAt)
            )
          );
        for (const d of pendingDrafts) {
          const ext = d.extraData as Record<string, unknown> | null;
          if (ext?.transferFromAssignmentId === source.id) {
            reservedDraftHours += Number(d.obligatedHours);
          }
        }
      }

      if (reservedDraftHours + data.obligatedHours > sourceObligated) {
        const availableToMove = Math.max(
          0,
          Math.round((sourceObligated - reservedDraftHours) * 100) / 100
        );
        throw new ValidationError(
          `ساعت قابل انتقال از ابلاغ مبدأ (${availableToMove}) کمتر از ساعت درخواستی (${data.obligatedHours}) است.`
        );
      }

      const [targetUnit] = await tx
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(
          and(eq(orgUnits.id, data.targetOrgUnitId), isNull(orgUnits.deletedAt))
        )
        .limit(1);
      if (!targetUnit) {
        throw new NotFoundError("واحد سازمانی مقصد یافت نشد.");
      }

      const roleSpec = await resolveAssignmentRoleSpec(tx, {
        roleType: data.roleType,
        positionId: data.positionId,
        teachingDisciplineId: data.teachingDisciplineId,
      });

      const now = new Date();
      let updatedSource = source;
      if (!deferSourceDecrement) {
        const remainingObligated = Math.max(
          0,
          Math.round((sourceObligated - data.obligatedHours) * 100) / 100
        );
        const nextSourceStatus =
          remainingObligated === 0 && sourceNonObligated === 0
            ? data.sourceDepletedStatus
            : source.status;

        const [savedSource] = await tx
          .update(assignments)
          .set({
            obligatedHours: remainingObligated.toFixed(2),
            status: nextSourceStatus,
            sourceMeta: markManualOverrides(source.sourceMeta, [
              "obligatedHours",
              ...(nextSourceStatus !== source.status ? ["status"] : []),
            ]),
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(assignments.id, source.id))
          .returning();
        updatedSource = savedSource;
      }

      const [createdTarget] = await tx
        .insert(assignments)
        .values({
          academicYearId: source.academicYearId,
          personnelId: source.personnelId,
          orgUnitId: data.targetOrgUnitId,
          roleType: roleSpec.roleType,
          positionId: roleSpec.positionId,
          teachingDisciplineId: roleSpec.teachingDisciplineId,
          decreeNumber: data.decreeNumber ?? null,
          obligatedHours: data.obligatedHours.toFixed(2),
          nonObligatedHours: data.nonObligatedHours.toFixed(2),
          status: data.targetStatus,
          notes: data.notes ?? null,
          extraData: deferSourceDecrement
            ? {
                transferFromAssignmentId: source.id,
                transferFromOrgUnitId: source.orgUnitId,
                sourceDepletedStatus: data.sourceDepletedStatus,
              }
            : null,
          sourceMeta: markManualOverrides(null, [
            "orgUnitId",
            "roleType",
            "obligatedHours",
            "status",
          ]),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return { source: updatedSource, target: createdTarget };
    },
    ({ source, target }) => ({
      actorId: actor.id,
      action: "assignment.transfer",
      module: "personnel",
      entityId: target.id,
      metadata: {
        sourceAssignmentId: source.id,
        sourceOrgUnitId: source.orgUnitId,
        targetOrgUnitId: target.orgUnitId,
        sourceRemainingObligatedHours: source.obligatedHours,
        sourceStatus: source.status,
        movedObligatedHours: target.obligatedHours,
        targetNonObligatedHours: target.nonObligatedHours,
        targetStatus: target.status,
      },
      ipAddress,
    })
  );
}
