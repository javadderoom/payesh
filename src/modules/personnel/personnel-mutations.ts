import { and, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { rethrowUniqueConflict } from "@/core/db/errors";
import {
  assignments,
  personnel,
  personnelQualifiedDisciplines,
  teachingDisciplines,
} from "@/core/db/schema";
import {
  ConflictError,
  NotFoundError,
  requirePermission,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import { parseOrThrow } from "./internal";
import {
  normalizeAndValidateMobile,
  normalizeAndValidateNationalCode,
  sameAsStored,
  validatePersonnelReferences,
} from "./personnel-shared";
import { createPersonnelSchema, updatePersonnelSchema } from "./validators";

/** Create a personnel profile with normalized text/digits and strict national code uniqueness. */
export async function createPersonnel(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createPersonnelSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(createPersonnelSchema, input);

  const normalizedNc = normalizeAndValidateNationalCode(data.nationalCode);
  const normalizedMobile = normalizeAndValidateMobile(data.mobile);

  const editedFields = Object.entries(input as Record<string, unknown>)
    .filter(([key, val]) => {
      if (val === undefined || val === null || key === "extraData") return false;
      if (Array.isArray(val) && val.length === 0) return false;
      return true;
    })
    .map(([key]) => key);

  const created = await withAudit(
    async (tx) => {
      const dupConditions = [eq(personnel.nationalCode, normalizedNc)];
      if (data.personnelCode) {
        dupConditions.push(eq(personnel.personnelCode, data.personnelCode));
      }
      const dup = await tx
        .select({ id: personnel.id })
        .from(personnel)
        .where(and(or(...dupConditions), isNull(personnel.deletedAt)))
        .limit(1);
      if (dup.length > 0) {
        throw new ConflictError("پرسنلی با این کد ملی یا شماره پرسنلی از قبل وجود دارد.");
      }

      const qualifiedDiscIds = await validatePersonnelReferences(tx, {
        primaryPositionId: data.primaryPositionId,
        primaryDisciplineId: data.primaryDisciplineId,
        currentDisciplineId: data.currentDisciplineId,
        qualifiedDisciplineIds: data.qualifiedDisciplineIds,
      });

      const resolvedCurrentJobFamily =
        data.currentJobFamily !== undefined
          ? data.currentJobFamily
          : (data.primaryJobFamily ?? null);
      const resolvedCurrentDisciplineId =
        data.currentDisciplineId !== undefined
          ? data.currentDisciplineId
          : (data.primaryDisciplineId ?? null);

      const [row] = await tx
        .insert(personnel)
        .values({
          nationalCode: normalizedNc,
          personnelCode: data.personnelCode ?? null,
          firstName: data.firstName,
          lastName: data.lastName,
          fatherName: data.fatherName ?? null,
          gender: data.gender ?? null,
          staffCategory: data.staffCategory,
          employmentType: data.employmentType ?? null,
          employmentStatus: data.employmentStatus,
          currentStatus: data.currentStatus ?? null,
          employmentState: data.employmentState ?? null,
          payrollStatus: data.payrollStatus ?? null,
          mobile: normalizedMobile ?? null,
          phone: data.phone ?? null,
          email: data.email ?? null,
          postalCode: data.postalCode ?? null,
          address: data.address ?? null,
          birthDate: data.birthDate ?? null,
          hireDate: data.hireDate ?? null,
          retirementDate: data.retirementDate ?? null,
          destinationOrgUnit: data.destinationOrgUnit ?? null,
          serviceYears: data.serviceYears ?? null,
          serviceMonths: data.serviceMonths ?? null,
          serviceDays: data.serviceDays ?? null,
          degree: data.degree ?? null,
          studyField: data.studyField ?? null,
          occupationalCategory: data.occupationalCategory ?? null,
          primaryJobFamily: data.primaryJobFamily ?? null,
          currentJobFamily: resolvedCurrentJobFamily,
          teachingJobFamily: data.teachingJobFamily ?? null,
          primaryPostTitle: data.primaryPostTitle ?? null,
          educationalPostTitle: data.educationalPostTitle ?? null,
          primaryPositionId: data.primaryPositionId ?? null,
          primaryDisciplineId: data.primaryDisciplineId ?? null,
          currentDisciplineId: resolvedCurrentDisciplineId,
          defaultObligatedHours:
            data.defaultObligatedHours !== undefined &&
            data.defaultObligatedHours !== null
              ? data.defaultObligatedHours.toFixed(2)
              : null,
          qualifiedRoles: Array.from(new Set(data.qualifiedRoles)),
          extraData: data.extraData ?? null,
          sourceMeta: markManualOverrides(null, editedFields),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      if (qualifiedDiscIds.length > 0) {
        await tx.insert(personnelQualifiedDisciplines).values(
          qualifiedDiscIds.map((teachingDisciplineId) => ({
            personnelId: row.id,
            teachingDisciplineId,
          }))
        );
      }

      return row;
    },
    (row) => ({
      actorId: actor.id,
      action: "personnel.create",
      module: "personnel",
      entityId: row.id,
      metadata: {
        nationalCode: row.nationalCode,
        fullName: `${row.firstName} ${row.lastName}`,
      },
      ipAddress,
    })
  ).catch((err) =>
    rethrowUniqueConflict(
      err,
      "پرسنلی با این کد ملی یا شماره پرسنلی از قبل وجود دارد."
    )
  );

  return created;
}

/** Update an active personnel record and record manual edits in sourceMeta. */
export async function updatePersonnel(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updatePersonnelSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(updatePersonnelSchema, input);

  const normalizedNc =
    data.nationalCode !== undefined
      ? normalizeAndValidateNationalCode(data.nationalCode)
      : undefined;
  const normalizedMobile = normalizeAndValidateMobile(data.mobile);

  const { updated } = await withAudit(
    async (tx) => {
      const [current] = await tx
        .select()
        .from(personnel)
        .where(and(eq(personnel.id, id), isNull(personnel.deletedAt)))
        .for("update")
        .limit(1);
      if (!current) {
        throw new NotFoundError("پرونده پرسنلی یافت نشد.");
      }

      const changedFields = Object.entries(data)
        .filter(([key, val]) => {
          if (val === undefined || key === "extraData" || key === "qualifiedDisciplineIds") {
            return false;
          }
          if (key === "nationalCode") return normalizedNc !== current.nationalCode;
          if (key === "mobile") return normalizedMobile !== current.mobile;
          return !sameAsStored(key, val, current[key as keyof typeof current]);
        })
        .map(([key]) => key);

      const conflictChecks: SQL[] = [];
      if (normalizedNc && normalizedNc !== current.nationalCode) {
        conflictChecks.push(eq(personnel.nationalCode, normalizedNc));
      }
      if (data.personnelCode && data.personnelCode !== current.personnelCode) {
        conflictChecks.push(eq(personnel.personnelCode, data.personnelCode));
      }
      if (conflictChecks.length > 0) {
        const dup = await tx
          .select({ id: personnel.id })
          .from(personnel)
          .where(
            and(
              or(...conflictChecks),
              isNull(personnel.deletedAt),
              ne(personnel.id, id)
            )
          )
          .limit(1);
        if (dup.length > 0) {
          throw new ConflictError(
            "پرسنل دیگری با این کد ملی یا شماره پرسنلی فعال است."
          );
        }
      }

      const uniqueQualIds = await validatePersonnelReferences(tx, {
        primaryPositionId: data.primaryPositionId,
        primaryDisciplineId: data.primaryDisciplineId,
        currentDisciplineId: data.currentDisciplineId,
        qualifiedDisciplineIds: data.qualifiedDisciplineIds,
      });

      const [saved] = await tx
        .update(personnel)
        .set({
          ...(normalizedNc !== undefined ? { nationalCode: normalizedNc } : {}),
          ...(data.personnelCode !== undefined
            ? { personnelCode: data.personnelCode }
            : {}),
          ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
          ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
          ...(data.fatherName !== undefined ? { fatherName: data.fatherName } : {}),
          ...(data.gender !== undefined ? { gender: data.gender } : {}),
          ...(data.staffCategory !== undefined
            ? { staffCategory: data.staffCategory }
            : {}),
          ...(data.employmentType !== undefined
            ? { employmentType: data.employmentType }
            : {}),
          ...(data.employmentStatus !== undefined
            ? { employmentStatus: data.employmentStatus }
            : {}),
          ...(data.currentStatus !== undefined
            ? { currentStatus: data.currentStatus }
            : {}),
          ...(data.employmentState !== undefined
            ? { employmentState: data.employmentState }
            : {}),
          ...(data.payrollStatus !== undefined
            ? { payrollStatus: data.payrollStatus }
            : {}),
          ...(normalizedMobile !== undefined ? { mobile: normalizedMobile } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.birthDate !== undefined ? { birthDate: data.birthDate } : {}),
          ...(data.hireDate !== undefined ? { hireDate: data.hireDate } : {}),
          ...(data.retirementDate !== undefined
            ? { retirementDate: data.retirementDate }
            : {}),
          ...(data.destinationOrgUnit !== undefined
            ? { destinationOrgUnit: data.destinationOrgUnit }
            : {}),
          ...(data.serviceYears !== undefined
            ? { serviceYears: data.serviceYears }
            : {}),
          ...(data.serviceMonths !== undefined
            ? { serviceMonths: data.serviceMonths }
            : {}),
          ...(data.serviceDays !== undefined
            ? { serviceDays: data.serviceDays }
            : {}),
          ...(data.degree !== undefined ? { degree: data.degree } : {}),
          ...(data.studyField !== undefined ? { studyField: data.studyField } : {}),
          ...(data.occupationalCategory !== undefined
            ? { occupationalCategory: data.occupationalCategory }
            : {}),
          ...(data.primaryJobFamily !== undefined
            ? { primaryJobFamily: data.primaryJobFamily }
            : {}),
          ...(data.currentJobFamily !== undefined
            ? { currentJobFamily: data.currentJobFamily }
            : {}),
          ...(data.teachingJobFamily !== undefined
            ? { teachingJobFamily: data.teachingJobFamily }
            : {}),
          ...(data.primaryPostTitle !== undefined
            ? { primaryPostTitle: data.primaryPostTitle }
            : {}),
          ...(data.educationalPostTitle !== undefined
            ? { educationalPostTitle: data.educationalPostTitle }
            : {}),
          ...(data.primaryPositionId !== undefined
            ? { primaryPositionId: data.primaryPositionId }
            : {}),
          ...(data.primaryDisciplineId !== undefined
            ? { primaryDisciplineId: data.primaryDisciplineId }
            : {}),
          ...(data.currentDisciplineId !== undefined
            ? { currentDisciplineId: data.currentDisciplineId }
            : {}),
          ...(data.defaultObligatedHours !== undefined
            ? {
                defaultObligatedHours:
                  data.defaultObligatedHours !== null
                    ? data.defaultObligatedHours.toFixed(2)
                    : null,
              }
            : {}),
          ...(data.qualifiedRoles !== undefined
            ? { qualifiedRoles: Array.from(new Set(data.qualifiedRoles)) }
            : {}),
          ...(data.extraData !== undefined ? { extraData: data.extraData } : {}),
          sourceMeta: markManualOverrides(current.sourceMeta, changedFields),
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(personnel.id, id))
        .returning();

      if (data.qualifiedDisciplineIds !== undefined) {
        await tx
          .delete(personnelQualifiedDisciplines)
          .where(eq(personnelQualifiedDisciplines.personnelId, id));
        if (uniqueQualIds.length > 0) {
          await tx.insert(personnelQualifiedDisciplines).values(
            uniqueQualIds.map((teachingDisciplineId) => ({
              personnelId: id,
              teachingDisciplineId,
            }))
          );
        }
      }

      return { existing: current, updated: saved, changedFields };
    },
    (result) => ({
      actorId: actor.id,
      action: "personnel.update",
      module: "personnel",
      entityId: result.updated.id,
      metadata: {
        changedFields: result.changedFields,
        before: {
          currentDisciplineId: result.existing.currentDisciplineId,
          currentJobFamily: result.existing.currentJobFamily,
          employmentStatus: result.existing.employmentStatus,
        },
        after: {
          currentDisciplineId: result.updated.currentDisciplineId,
          currentJobFamily: result.updated.currentJobFamily,
          employmentStatus: result.updated.employmentStatus,
        },
      },
      ipAddress,
    })
  ).catch((err) =>
    rethrowUniqueConflict(
      err,
      "پرسنل دیگری با این کد ملی یا شماره پرسنلی فعال است."
    )
  );

  return updated;
}

/** Soft-delete a personnel profile while preserving historical assignments and audit logs. */
export async function softDeletePersonnel(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  await withAudit(async (tx) => {
    const [row] = await tx
      .select()
      .from(personnel)
      .where(and(eq(personnel.id, id), isNull(personnel.deletedAt)))
      .for("update")
      .limit(1);
    if (!row) {
      throw new NotFoundError("پرونده پرسنلی یافت نشد.");
    }

    const blockingAssigns = await tx
      .select({ status: assignments.status })
      .from(assignments)
      .where(
        and(
          eq(assignments.personnelId, id),
          inArray(assignments.status, ["active", "draft"]),
          isNull(assignments.deletedAt)
        )
      );
    if (blockingAssigns.length > 0) {
      const activeCount = blockingAssigns.filter(
        (a) => a.status === "active"
      ).length;
      const draftCount = blockingAssigns.filter(
        (a) => a.status === "draft"
      ).length;
      const parts: string[] = [];
      if (activeCount > 0) parts.push(`${activeCount} ابلاغ فعال`);
      if (draftCount > 0) parts.push(`${draftCount} ابلاغ پیش‌نویس`);
      throw new ConflictError(
        `امکان بایگانی پرسنل وجود ندارد؛ ${parts.join(" و ")} دارد. ابتدا آن‌ها را نهایی، پایان یا حذف کنید.`
      );
    }

    const now = new Date();
    await tx
      .update(personnel)
      .set({
        deletedAt: now,
        deletedBy: actor.id,
        updatedAt: now,
        updatedBy: actor.id,
      })
      .where(eq(personnel.id, id));

    return row;
  }, (row) => ({
    actorId: actor.id,
    action: "personnel.delete",
    module: "personnel",
    entityId: row.id,
    metadata: {
      nationalCode: row.nationalCode,
      fullName: `${row.firstName} ${row.lastName}`,
    },
    ipAddress,
  }));
}

/** Restore a soft-deleted personnel profile if no active nationalCode/personnelCode conflict exists. */
export async function restorePersonnel(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  const restored = await withAudit(
    async (tx) => {
      const [deletedRow] = await tx
        .select()
        .from(personnel)
        .where(eq(personnel.id, id))
        .for("update")
        .limit(1);
      if (!deletedRow || !deletedRow.deletedAt) {
        throw new NotFoundError("پرونده پرسنلی بایگانی‌شده یافت نشد.");
      }

      const dupConditions = [eq(personnel.nationalCode, deletedRow.nationalCode)];
      if (deletedRow.personnelCode) {
        dupConditions.push(eq(personnel.personnelCode, deletedRow.personnelCode));
      }

      const conflict = await tx
        .select({ id: personnel.id })
        .from(personnel)
        .where(
          and(
            or(...dupConditions),
            isNull(personnel.deletedAt),
            ne(personnel.id, id)
          )
        )
        .limit(1);
      if (conflict.length > 0) {
        throw new ConflictError(
          "امکان بازیابی وجود ندارد؛ پرسنل فعالی با همین کد ملی یا شماره پرسنلی ثبت شده است."
        );
      }

      const [row] = await tx
        .update(personnel)
        .set({
          deletedAt: null,
          deletedBy: null,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(personnel.id, id))
        .returning();

      return row;
    },
    (row) => ({
      actorId: actor.id,
      action: "personnel.restore",
      module: "personnel",
      entityId: row.id,
      metadata: {
        nationalCode: row.nationalCode,
        fullName: `${row.firstName} ${row.lastName}`,
      },
      ipAddress,
    })
  ).catch((err) =>
    rethrowUniqueConflict(
      err,
      "امکان بازیابی وجود ندارد؛ پرسنل فعالی با همین کد ملی یا شماره پرسنلی ثبت شده است."
    )
  );

  return restored;
}

/** Add a single teaching discipline to a personnel member's qualified list atomically. */
export async function addQualifiedDiscipline(
  actor: SessionUser | null | undefined,
  personnelId: string,
  disciplineId: string,
  ipAddress?: string
): Promise<{ added: boolean }> {
  requirePermission(actor, "personnel:edit");

  return withAudit(
    async (tx) => {
      const [person] = await tx
        .select({ id: personnel.id })
        .from(personnel)
        .where(and(eq(personnel.id, personnelId), isNull(personnel.deletedAt)))
        .limit(1);
      if (!person) {
        throw new NotFoundError("پرونده پرسنلی یافت نشد.");
      }

      const [disc] = await tx
        .select({ id: teachingDisciplines.id })
        .from(teachingDisciplines)
        .where(eq(teachingDisciplines.id, disciplineId))
        .limit(1);
      if (!disc) {
        throw new NotFoundError("رشته تدریس یافت نشد.");
      }

      const inserted = await tx
        .insert(personnelQualifiedDisciplines)
        .values({
          personnelId,
          teachingDisciplineId: disciplineId,
        })
        .onConflictDoNothing()
        .returning({ personnelId: personnelQualifiedDisciplines.personnelId });

      return { added: inserted.length > 0 };
    },
    (res) => ({
      actorId: actor.id,
      action: "personnel.add_qualified_discipline",
      module: "personnel",
      entityId: personnelId,
      metadata: { disciplineId, added: res.added },
      ipAddress,
    })
  );
}
