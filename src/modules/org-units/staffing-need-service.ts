import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
} from "@/core/db/schema";
import {
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import { parseOrThrow } from "./internal";
import { upsertStaffingNeedSchema } from "./validators";

/** List hour-based staffing needs for a school/unit in an academic year. */
export async function listUnitStaffingNeeds(
  actor: SessionUser | null | undefined,
  orgUnitId: string,
  academicYearId: string
) {
  requirePermission(actor, "org_units:view");

  return db
    .select({
      id: unitStaffingNeeds.id,
      externalKey: unitStaffingNeeds.externalKey,
      academicYearId: unitStaffingNeeds.academicYearId,
      orgUnitId: unitStaffingNeeds.orgUnitId,
      roleType: unitStaffingNeeds.roleType,
      positionId: unitStaffingNeeds.positionId,
      positionTitle: positionCatalog.title,
      teachingDisciplineId: unitStaffingNeeds.teachingDisciplineId,
      disciplineName: teachingDisciplines.name,
      requiredHours: unitStaffingNeeds.requiredHours,
      requiredHeadcount: unitStaffingNeeds.requiredHeadcount,
      notes: unitStaffingNeeds.notes,
      updatedAt: unitStaffingNeeds.updatedAt,
    })
    .from(unitStaffingNeeds)
    .leftJoin(positionCatalog, eq(unitStaffingNeeds.positionId, positionCatalog.id))
    .leftJoin(
      teachingDisciplines,
      eq(unitStaffingNeeds.teachingDisciplineId, teachingDisciplines.id)
    )
    .where(
      and(
        eq(unitStaffingNeeds.orgUnitId, orgUnitId),
        eq(unitStaffingNeeds.academicYearId, academicYearId),
        isNull(unitStaffingNeeds.deletedAt)
      )
    )
    .orderBy(asc(unitStaffingNeeds.roleType), asc(teachingDisciplines.name));
}

/** Create or update a school staffing need (hours-based) for an academic year. */
export async function upsertUnitStaffingNeed(
  actor: SessionUser | null | undefined,
  input: z.input<typeof upsertStaffingNeedSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");
  const data = parseOrThrow(upsertStaffingNeedSchema, input);

  let resolvedRoleType = data.roleType;
  let resolvedPositionId: string | null = data.positionId ?? null;
  let requiresDiscipline = data.roleType === "teacher";
  let isSingletonPositionRole = resolvedRoleType === "principal";

  if (resolvedPositionId) {
    const [pos] = await db
      .select()
      .from(positionCatalog)
      .where(eq(positionCatalog.id, resolvedPositionId))
      .limit(1);
    if (!pos) {
      throw new NotFoundError("سمت انتخاب‌شده یافت نشد.");
    }
    resolvedRoleType = pos.roleType;
    requiresDiscipline = pos.requiresDiscipline;
    isSingletonPositionRole = resolvedRoleType === "principal";
  }

  if (!resolvedRoleType) {
    throw new ValidationError("تعیین سمت یا نوع نقش الزامی است.");
  }

  const activeRolePositions = await db
    .select()
    .from(positionCatalog)
    .where(
      and(
        eq(positionCatalog.roleType, resolvedRoleType),
        eq(positionCatalog.isActive, true)
      )
    );

  if (activeRolePositions.length === 1) {
    isSingletonPositionRole = true;
    if (!resolvedPositionId) {
      resolvedPositionId = activeRolePositions[0].id;
      requiresDiscipline = activeRolePositions[0].requiresDiscipline;
    }
  }

  if (requiresDiscipline && !data.teachingDisciplineId) {
    throw new ValidationError("برای نیاز تدریس، انتخاب رشته تدریس الزامی است.");
  }

  const finalDisciplineId = requiresDiscipline
    ? (data.teachingDisciplineId ?? null)
    : null;

  const [[year], [unit]] = await Promise.all([
    db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, data.academicYearId))
      .limit(1),
    db
      .select({ id: orgUnits.id })
      .from(orgUnits)
      .where(and(eq(orgUnits.id, data.orgUnitId), isNull(orgUnits.deletedAt)))
      .limit(1),
  ]);
  if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");
  if (!unit) throw new NotFoundError("واحد سازمانی یافت نشد.");

  if (finalDisciplineId) {
    const [disc] = await db
      .select({ id: teachingDisciplines.id })
      .from(teachingDisciplines)
      .where(eq(teachingDisciplines.id, finalDisciplineId))
      .limit(1);
    if (!disc) throw new NotFoundError("رشته تدریس یافت نشد.");
  }

  const disciplineMatch = finalDisciplineId
    ? eq(unitStaffingNeeds.teachingDisciplineId, finalDisciplineId)
    : isNull(unitStaffingNeeds.teachingDisciplineId);

  const externalKey = data.externalKey?.trim() || null;

  const { record, existingBefore } = await db
    .transaction(async (tx) => {
      let existingRows;

      if (externalKey) {
        existingRows = await tx
          .select()
          .from(unitStaffingNeeds)
          .where(
            and(
              eq(unitStaffingNeeds.academicYearId, data.academicYearId),
              eq(unitStaffingNeeds.externalKey, externalKey),
              isNull(unitStaffingNeeds.deletedAt)
            )
          )
          .for("update")
          .limit(1);
      } else {
        const positionMatch = resolvedPositionId
          ? eq(unitStaffingNeeds.positionId, resolvedPositionId)
          : isNull(unitStaffingNeeds.positionId);

        const baseConditions = [
          eq(unitStaffingNeeds.academicYearId, data.academicYearId),
          eq(unitStaffingNeeds.orgUnitId, data.orgUnitId),
          eq(unitStaffingNeeds.roleType, resolvedRoleType),
          disciplineMatch,
          isNull(unitStaffingNeeds.externalKey),
          isNull(unitStaffingNeeds.deletedAt),
        ];

        existingRows = await tx
          .select()
          .from(unitStaffingNeeds)
          .where(and(...baseConditions, positionMatch))
          .for("update")
          .limit(1);

        if (
          existingRows.length === 0 &&
          resolvedPositionId &&
          isSingletonPositionRole
        ) {
          existingRows = await tx
            .select()
            .from(unitStaffingNeeds)
            .where(and(...baseConditions, isNull(unitStaffingNeeds.positionId)))
            .for("update")
            .limit(1);
        }
      }

      const now = new Date();
      const existing = existingRows[0];

      if (existing) {
        const [updated] = await tx
          .update(unitStaffingNeeds)
          .set({
            orgUnitId: data.orgUnitId,
            roleType: resolvedRoleType,
            positionId: resolvedPositionId ?? existing.positionId,
            teachingDisciplineId: finalDisciplineId,
            requiredHours: data.requiredHours.toFixed(2),
            requiredHeadcount:
              data.requiredHeadcount !== undefined
                ? data.requiredHeadcount
                : existing.requiredHeadcount,
            notes: data.notes !== undefined ? data.notes : existing.notes,
            sourceMeta: markManualOverrides(existing.sourceMeta, [
              "requiredHours",
              "requiredHeadcount",
              "notes",
            ]),
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(unitStaffingNeeds.id, existing.id))
          .returning();

        return { record: updated, existingBefore: existing };
      }

      const [created] = await tx
        .insert(unitStaffingNeeds)
        .values({
          externalKey,
          academicYearId: data.academicYearId,
          orgUnitId: data.orgUnitId,
          roleType: resolvedRoleType,
          positionId: resolvedPositionId,
          teachingDisciplineId: finalDisciplineId,
          requiredHours: data.requiredHours.toFixed(2),
          requiredHeadcount: data.requiredHeadcount ?? null,
          notes: data.notes ?? null,
          sourceMeta: markManualOverrides(null, [
            "requiredHours",
            "requiredHeadcount",
            "notes",
          ]),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return { record: created, existingBefore: null };
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "این نیاز نیروی انسانی قبلاً برای این واحد و سال تحصیلی ثبت شده است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: existingBefore ? "staffing_need.update" : "staffing_need.create",
    module: "org_units",
    entityId: record.id,
    metadata: existingBefore
      ? {
          orgUnitId: data.orgUnitId,
          beforeHours: existingBefore.requiredHours,
          afterHours: record.requiredHours,
        }
      : {
          orgUnitId: data.orgUnitId,
          roleType: resolvedRoleType,
          requiredHours: record.requiredHours,
        },
    ipAddress,
  });

  return record;
}

/** Soft-delete a unit staffing need record. */
export async function softDeleteUnitStaffingNeed(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");

  const [existing] = await db
    .select()
    .from(unitStaffingNeeds)
    .where(and(eq(unitStaffingNeeds.id, id), isNull(unitStaffingNeeds.deletedAt)))
    .limit(1);
  if (!existing) {
    throw new NotFoundError("رکورد نیاز ساعتی یافت نشد.");
  }

  const now = new Date();
  await db
    .update(unitStaffingNeeds)
    .set({
      deletedAt: now,
      deletedBy: actor.id,
      updatedAt: now,
      updatedBy: actor.id,
    })
    .where(eq(unitStaffingNeeds.id, id));

  await logAuditEvent({
    actorId: actor.id,
    action: "staffing_need.delete",
    module: "org_units",
    entityId: id,
    metadata: { orgUnitId: existing.orgUnitId, roleType: existing.roleType },
    ipAddress,
  });
}

/** List active assignments for an org unit in a given academic year. */
export async function listOrgUnitAssignments(
  actor: SessionUser | null | undefined,
  orgUnitId: string,
  academicYearId: string,
  options: { includeDrafts?: boolean } = {}
) {
  requirePermission(actor, "org_units:view");

  const statusFilter = options.includeDrafts
    ? inArray(assignments.status, ["active", "draft"])
    : eq(assignments.status, "active");

  return db
    .select({
      id: assignments.id,
      personnelId: assignments.personnelId,
      firstName: personnel.firstName,
      lastName: personnel.lastName,
      nationalCode: personnel.nationalCode,
      personnelCode: personnel.personnelCode,
      roleType: assignments.roleType,
      positionId: assignments.positionId,
      positionTitle: positionCatalog.title,
      teachingDisciplineId: assignments.teachingDisciplineId,
      disciplineName: teachingDisciplines.name,
      decreeNumber: assignments.decreeNumber,
      obligatedHours: assignments.obligatedHours,
      nonObligatedHours: assignments.nonObligatedHours,
      status: assignments.status,
    })
    .from(assignments)
    .innerJoin(
      personnel,
      and(eq(assignments.personnelId, personnel.id), isNull(personnel.deletedAt))
    )
    .leftJoin(positionCatalog, eq(assignments.positionId, positionCatalog.id))
    .leftJoin(
      teachingDisciplines,
      eq(assignments.teachingDisciplineId, teachingDisciplines.id)
    )
    .where(
      and(
        eq(assignments.orgUnitId, orgUnitId),
        eq(assignments.academicYearId, academicYearId),
        statusFilter,
        isNull(assignments.deletedAt)
      )
    )
    .orderBy(asc(personnel.lastName), asc(personnel.firstName));
}
