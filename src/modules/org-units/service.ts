import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { pickColumns } from "@/core/db/projection";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import {
  escapeIlikePattern,
  normalizeDigits,
  normalizePersianText,
} from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import {
  createOrgUnitSchema,
  updateOrgUnitSchema,
  upsertStaffingNeedSchema,
} from "./validators";

export const ORG_UNIT_SELECTABLE_COLUMNS = {
  id: orgUnits.id,
  externalKey: orgUnits.externalKey,
  dependencyParentKey: orgUnits.dependencyParentKey,
  parentSchoolId: orgUnits.parentSchoolId,
  unitCode: orgUnits.unitCode,
  parentUnitCode: orgUnits.parentUnitCode,
  name: orgUnits.name,
  unitType: orgUnits.unitType,
  unitSubtype: orgUnits.unitSubtype,
  province: orgUnits.province,
  district: orgUnits.district,
  educationLevel: orgUnits.educationLevel,
  modality: orgUnits.modality,
  subModality: orgUnits.subModality,
  genderType: orgUnits.genderType,
  shiftType: orgUnits.shiftType,
  subShiftType: orgUnits.subShiftType,
  locationType: orgUnits.locationType,
  annexStatus: orgUnits.annexStatus,
  governanceType: orgUnits.governanceType,
  schoolGrade: orgUnits.schoolGrade,
  complexType: orgUnits.complexType,
  activityStatus: orgUnits.activityStatus,
  isActive: orgUnits.isActive,
  isPoolUnit: orgUnits.isPoolUnit,
  postalCode: orgUnits.postalCode,
  phone: orgUnits.phone,
  address: orgUnits.address,
  studentCountTotal: orgUnits.studentCountTotal,
  studentCount: orgUnits.studentCount,
  dormStudentCount: orgUnits.dormStudentCount,
  inclusiveStudentCount: orgUnits.inclusiveStudentCount,
  labCount: orgUnits.labCount,
  workshopCount: orgUnits.workshopCount,
  siteComputerCount: orgUnits.siteComputerCount,
  kitchenCount: orgUnits.kitchenCount,
  diningHallCount: orgUnits.diningHallCount,
  janitorRoomCount: orgUnits.janitorRoomCount,
  classroomCount: orgUnits.classroomCount,
  computerRoomCount: orgUnits.computerRoomCount,
  isShahed: orgUnits.isShahed,
  isQuranic: orgUnits.isQuranic,
  createdAt: orgUnits.createdAt,
  updatedAt: orgUnits.updatedAt,
} as const;

export type OrgUnitField = keyof typeof ORG_UNIT_SELECTABLE_COLUMNS;

export const ORG_UNIT_SUMMARY_FIELDS: readonly OrgUnitField[] = [
  "id",
  "unitCode",
  "name",
  "unitType",
  "unitSubtype",
  "educationLevel",
  "governanceType",
  "genderType",
  "shiftType",
  "studentCount",
  "phone",
  "isActive",
  "isPoolUnit",
];

export type OrgUnitPoolFilter =
  | "all"
  | "manual_pool"
  | "manual_non_pool"
  | "auto";

export interface ListOrgUnitsFilters {
  search?: string;
  unitType?: "school" | "admin_unit";
  unitSubtype?: string;
  educationLevel?: string;
  governanceType?: string;
  annexStatus?: string;
  poolMode?: OrgUnitPoolFilter;
  isActive?: boolean;
  includeDeleted?: boolean;
  onlyDeleted?: boolean;
  fields?: readonly OrgUnitField[];
  page?: number;
  pageSize?: number;
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(res.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  }
  return res.data;
}

/** List organizational units with allowlisted column projection and normalized search. */
export async function listOrgUnits(
  actor: SessionUser | null | undefined,
  filters: ListOrgUnitsFilters = {}
) {
  requirePermission(actor, "org_units:view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conditions: SQL[] = [];
  if (filters.onlyDeleted) {
    conditions.push(isNotNull(orgUnits.deletedAt));
  } else if (!filters.includeDeleted) {
    conditions.push(isNull(orgUnits.deletedAt));
  }
  if (filters.unitType) {
    conditions.push(eq(orgUnits.unitType, filters.unitType));
  }
  if (filters.unitSubtype) {
    conditions.push(
      eq(orgUnits.unitSubtype, normalizePersianText(filters.unitSubtype))
    );
  }
  if (filters.educationLevel) {
    conditions.push(
      eq(orgUnits.educationLevel, normalizePersianText(filters.educationLevel))
    );
  }
  if (filters.governanceType) {
    conditions.push(
      eq(orgUnits.governanceType, normalizePersianText(filters.governanceType))
    );
  }
  if (filters.annexStatus) {
    conditions.push(
      eq(orgUnits.annexStatus, normalizePersianText(filters.annexStatus))
    );
  }
  if (filters.isActive !== undefined) {
    conditions.push(eq(orgUnits.isActive, filters.isActive));
  }
  if (filters.poolMode === "manual_pool") {
    conditions.push(eq(orgUnits.isPoolUnit, true));
  } else if (filters.poolMode === "manual_non_pool") {
    conditions.push(eq(orgUnits.isPoolUnit, false));
  } else if (filters.poolMode === "auto") {
    conditions.push(isNull(orgUnits.isPoolUnit));
  }
  if (filters.search) {
    const cleanSearch = normalizePersianText(filters.search);
    if (cleanSearch) {
      const escapedName = escapeIlikePattern(cleanSearch);
      const escapedCode = escapeIlikePattern(normalizeDigits(cleanSearch));
      conditions.push(
        or(
          ilike(orgUnits.name, `%${escapedName}%`),
          ilike(orgUnits.unitCode, `%${escapedCode}%`)
        )!
      );
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const projection = pickColumns(
    ORG_UNIT_SELECTABLE_COLUMNS,
    filters.fields,
    ORG_UNIT_SUMMARY_FIELDS
  );

  const [countRows, items] = await Promise.all([
    db.select({ total: count() }).from(orgUnits).where(whereClause),
    db
      .select(projection)
      .from(orgUnits)
      .where(whereClause)
      .orderBy(asc(orgUnits.name))
      .limit(pageSize)
      .offset(offset),
  ]);

  return {
    items: items as unknown as Array<
      Partial<typeof orgUnits.$inferSelect> & { id: string }
    >,
    total: Number(countRows[0]?.total ?? 0),
    page,
    pageSize,
  };
}

/** Return all non-deleted org units for dropdown selectors (no 100-row cap). */
export async function listOrgUnitOptions(
  actor: SessionUser | null | undefined,
  options: { onlyActive?: boolean } = {}
): Promise<Array<{ id: string; name: string; unitCode: string; isActive: boolean }>> {
  requirePermission(actor, "org_units:view");

  const conditions: SQL[] = [isNull(orgUnits.deletedAt)];
  if (options.onlyActive) {
    conditions.push(eq(orgUnits.isActive, true));
  }

  const rows = await db
    .select({
      id: orgUnits.id,
      name: orgUnits.name,
      unitCode: orgUnits.unitCode,
      isActive: orgUnits.isActive,
    })
    .from(orgUnits)
    .where(and(...conditions))
    .orderBy(asc(orgUnits.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name ?? row.unitCode ?? "بدون نام",
    unitCode: row.unitCode ?? "",
    isActive: row.isActive !== false,
  }));
}

/** Return sorted distinct non-empty education levels across active org units. */
export async function listOrgUnitEducationLevels(
  actor: SessionUser | null | undefined
): Promise<string[]> {
  requirePermission(actor, "org_units:view");

  const rows = await db
    .selectDistinct({ educationLevel: orgUnits.educationLevel })
    .from(orgUnits)
    .where(and(isNull(orgUnits.deletedAt), sql`${orgUnits.educationLevel} IS NOT NULL`))
    .orderBy(asc(orgUnits.educationLevel));

  return rows
    .map((r) => r.educationLevel)
    .filter((v): v is string => Boolean(v && v.trim().length > 0));
}

/** Fetch full org unit detail along with creator/updater display names. */
export async function getOrgUnitDetail(
  actor: SessionUser | null | undefined,
  id: string
) {
  requirePermission(actor, "org_units:view");

  const rows = await db
    .select()
    .from(orgUnits)
    .where(and(eq(orgUnits.id, id), isNull(orgUnits.deletedAt)))
    .limit(1);

  const unit = rows[0];
  if (!unit) {
    throw new NotFoundError("واحد سازمانی یافت نشد.");
  }

  const userIds = Array.from(
    new Set([unit.createdBy, unit.updatedBy].filter((v): v is string => Boolean(v)))
  );
  const actorNames = new Map<string, string>();
  if (userIds.length > 0) {
    const userRows = await db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(inArray(users.id, userIds));
    for (const u of userRows) {
      actorNames.set(u.id, u.fullName);
    }
  }

  const [parentRows, annexRows] = await Promise.all([
    unit.parentSchoolId
      ? db
          .select({
            id: orgUnits.id,
            unitCode: orgUnits.unitCode,
            name: orgUnits.name,
          })
          .from(orgUnits)
          .where(and(eq(orgUnits.id, unit.parentSchoolId), isNull(orgUnits.deletedAt)))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({
        id: orgUnits.id,
        unitCode: orgUnits.unitCode,
        name: orgUnits.name,
        isActive: orgUnits.isActive,
        studentCount: orgUnits.studentCount,
      })
      .from(orgUnits)
      .where(and(eq(orgUnits.parentSchoolId, unit.id), isNull(orgUnits.deletedAt)))
      .orderBy(asc(orgUnits.name)),
  ]);

  return {
    ...unit,
    createdByName: unit.createdBy ? (actorNames.get(unit.createdBy) ?? null) : null,
    updatedByName: unit.updatedBy ? (actorNames.get(unit.updatedBy) ?? null) : null,
    parentSchool: parentRows[0] ?? null,
    annexes: annexRows,
  };
}

/** Create a school or admin unit; auto-generates ADM-xx codes for admin units when omitted. */
export async function createOrgUnit(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createOrgUnitSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");
  const data = parseOrThrow(createOrgUnitSchema, input);

  if (data.unitType === "school" && (!data.unitCode || data.unitCode.length === 0)) {
    throw new ValidationError("کد رسمی واحد برای مدارس الزامی است.");
  }

  // Only fields the user actually sent are manual edits; Zod defaults are not.
  const editedFields = Object.entries(input as Record<string, unknown>)
    .filter(([key, val]) => val !== undefined && key !== "unitType")
    .map(([key]) => key);

  const created = await db
    .transaction(async (tx) => {
      let finalUnitCode = data.unitCode?.trim();

      if (!finalUnitCode && data.unitType === "admin_unit") {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext('org_units_adm_code'))`
        );
        const maxRes = await tx.execute<{ max_num: number }>(sql`
        SELECT COALESCE(MAX(substring(${orgUnits.unitCode} FROM 5)::int), 0)::int AS max_num
        FROM ${orgUnits}
        WHERE ${orgUnits.unitCode} ~ '^ADM-[0-9]+$'
      `);
        const maxNum = Number(maxRes.rows[0]?.max_num ?? 0);
        finalUnitCode = `ADM-${String(maxNum + 1).padStart(2, "0")}`;
      }

      if (!finalUnitCode) {
        throw new ValidationError("کد واحد سازمانی الزامی است.");
      }

      const dup = await tx
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(and(eq(orgUnits.unitCode, finalUnitCode), isNull(orgUnits.deletedAt)))
        .limit(1);
      if (dup.length > 0) {
        throw new ConflictError("واحد سازمانی فعالی با این کد از قبل وجود دارد.");
      }

      const [row] = await tx
        .insert(orgUnits)
        .values({
          externalKey: data.externalKey ?? null,
          dependencyParentKey: data.dependencyParentKey ?? null,
          parentSchoolId: data.parentSchoolId ?? null,
          unitCode: finalUnitCode,
          parentUnitCode: data.parentUnitCode ?? null,
          name: data.name,
          unitType: data.unitType,
          unitSubtype: data.unitSubtype ?? null,
          province: data.province ?? null,
          district: data.district ?? null,
          educationLevel: data.educationLevel ?? null,
          modality: data.modality ?? null,
          subModality: data.subModality ?? null,
          genderType: data.genderType ?? null,
          shiftType: data.shiftType ?? null,
          subShiftType: data.subShiftType ?? null,
          locationType: data.locationType ?? null,
          annexStatus: data.annexStatus ?? null,
          governanceType: data.governanceType ?? null,
          schoolGrade: data.schoolGrade ?? null,
          complexType: data.complexType ?? null,
          activityStatus:
            data.activityStatus ?? (data.isActive ? "فعال" : "غیرفعال"),
          isActive: data.isActive,
          isPoolUnit: data.isPoolUnit ?? null,
          postalCode: data.postalCode || null,
          phone: data.phone || null,
          address: data.address ?? null,
          studentCountTotal: data.studentCountTotal ?? 0,
          studentCount: data.studentCount ?? 0,
          dormStudentCount: data.dormStudentCount ?? 0,
          inclusiveStudentCount: data.inclusiveStudentCount ?? 0,
          labCount: data.labCount ?? 0,
          workshopCount: data.workshopCount ?? 0,
          siteComputerCount: data.siteComputerCount ?? 0,
          kitchenCount: data.kitchenCount ?? 0,
          diningHallCount: data.diningHallCount ?? 0,
          janitorRoomCount: data.janitorRoomCount ?? 0,
          classroomCount: data.classroomCount ?? 0,
          computerRoomCount: data.computerRoomCount ?? 0,
          isShahed: data.isShahed ?? false,
          isQuranic: data.isQuranic ?? false,
          sourceMeta: markManualOverrides(null, editedFields),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return row;
    })
    .catch((err) =>
      rethrowUniqueConflict(err, "واحد سازمانی فعالی با این کد از قبل وجود دارد.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "org_unit.create",
    module: "org_units",
    entityId: created.id,
    metadata: {
      unitCode: created.unitCode,
      name: created.name,
      unitType: created.unitType,
    },
    ipAddress,
  });

  return created;
}

/** Update an active org unit and record manually edited fields in sourceMeta. */
export async function updateOrgUnit(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updateOrgUnitSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");
  const data = parseOrThrow(updateOrgUnitSchema, input);

  const { existing, updated, changedFields } = await db
    .transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(orgUnits)
        .where(and(eq(orgUnits.id, id), isNull(orgUnits.deletedAt)))
        .for("update")
        .limit(1);
      if (!current) {
        throw new NotFoundError("واحد سازمانی یافت نشد.");
      }

      if (data.unitCode && data.unitCode !== current.unitCode) {
        const dup = await tx
          .select({ id: orgUnits.id })
          .from(orgUnits)
          .where(
            and(
              eq(orgUnits.unitCode, data.unitCode),
              isNull(orgUnits.deletedAt),
              ne(orgUnits.id, id)
            )
          )
          .limit(1);
        if (dup.length > 0) {
          throw new ConflictError("واحد سازمانی دیگری با این کد فعال است.");
        }
      }

      if (data.parentSchoolId && data.parentSchoolId === id) {
        throw new ValidationError("واحد سازمانی نمی‌تواند مدرسه مادرِ خودش باشد.");
      }

      // Only record fields whose normalized values actually changed so
      // saving the edit form does not freeze untouched fields against re-import.
      const normalizedEntries: Array<[keyof typeof current & string, unknown]> = [];
      for (const [key, rawVal] of Object.entries(data)) {
        if (rawVal === undefined) continue;
        const normalizedVal =
          key === "postalCode" || key === "phone"
            ? rawVal || null
            : rawVal;
        const currentVal = (current as Record<string, unknown>)[key] ?? null;
        if ((normalizedVal ?? null) !== currentVal) {
          normalizedEntries.push([key as keyof typeof current & string, normalizedVal]);
        }
      }

      if (normalizedEntries.length === 0) {
        return { existing: current, updated: current, changedFields: [] as string[] };
      }

      const patch: Record<string, unknown> = {};
      const actualChangedFields: string[] = [];
      for (const [key, val] of normalizedEntries) {
        patch[key] = val;
        actualChangedFields.push(key);
      }

      const [saved] = await tx
        .update(orgUnits)
        .set({
          ...patch,
          sourceMeta: markManualOverrides(current.sourceMeta, actualChangedFields),
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(orgUnits.id, id))
        .returning();

      return { existing: current, updated: saved, changedFields: actualChangedFields };
    })
    .catch((err) =>
      rethrowUniqueConflict(err, "واحد سازمانی دیگری با این کد فعال است.")
    );

  if (changedFields.length === 0) {
    return updated;
  }

  await logAuditEvent({
    actorId: actor.id,
    action: "org_unit.update",
    module: "org_units",
    entityId: updated.id,
    metadata: {
      changedFields,
      before: { name: existing.name, phone: existing.phone },
      after: { name: updated.name, phone: updated.phone },
    },
    ipAddress,
  });

  return updated;
}

/** Soft-delete an organizational unit (never hard-deletes). */
export async function softDeleteOrgUnit(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");

  const existing = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(orgUnits)
      .where(and(eq(orgUnits.id, id), isNull(orgUnits.deletedAt)))
      .for("update")
      .limit(1);
    if (!row) {
      throw new NotFoundError("واحد سازمانی یافت نشد.");
    }

    // Archiving must not silently hide active or draft hours from balance reports or staffing plans.
    const [activeAssignmentCount] = await tx
      .select({ value: count() })
      .from(assignments)
      .where(
        and(
          eq(assignments.orgUnitId, id),
          eq(assignments.status, "active"),
          isNull(assignments.deletedAt)
        )
      );

    const [draftAssignmentCount] = await tx
      .select({ value: count() })
      .from(assignments)
      .where(
        and(
          eq(assignments.orgUnitId, id),
          eq(assignments.status, "draft"),
          isNull(assignments.deletedAt)
        )
      );

    const [currentYear] = await tx
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.isCurrent, true))
      .limit(1);

    const [currentYearNeedCount] = currentYear
      ? await tx
          .select({ value: count() })
          .from(unitStaffingNeeds)
          .where(
            and(
              eq(unitStaffingNeeds.orgUnitId, id),
              eq(unitStaffingNeeds.academicYearId, currentYear.id),
              isNull(unitStaffingNeeds.deletedAt)
            )
          )
      : [{ value: 0 }];

    if (
      activeAssignmentCount.value > 0 ||
      draftAssignmentCount.value > 0 ||
      currentYearNeedCount.value > 0
    ) {
      const reasons: string[] = [];
      if (activeAssignmentCount.value > 0) {
        reasons.push(`${activeAssignmentCount.value} ابلاغ فعال`);
      }
      if (draftAssignmentCount.value > 0) {
        reasons.push(`${draftAssignmentCount.value} ابلاغ پیش‌نویس`);
      }
      if (currentYearNeedCount.value > 0) {
        reasons.push(`${currentYearNeedCount.value} نیاز ساعتی سال تحصیلی جاری`);
      }
      throw new ConflictError(
        `امکان بایگانی واحد سازمانی وجود ندارد؛ ${reasons.join("، ")} دارد. ابتدا آن‌ها را نهایی، پایان یا حذف کنید.`
      );
    }

    const now = new Date();
    await tx
      .update(orgUnits)
      .set({
        deletedAt: now,
        deletedBy: actor.id,
        updatedAt: now,
        updatedBy: actor.id,
      })
      .where(eq(orgUnits.id, id));

    return row;
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "org_unit.delete",
    module: "org_units",
    entityId: id,
    metadata: { unitCode: existing.unitCode, name: existing.name },
    ipAddress,
  });
}

/** Restore a soft-deleted organizational unit if no active unitCode conflict exists. */
export async function restoreOrgUnit(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "org_units:edit");

  const restored = await db
    .transaction(async (tx) => {
      const [deletedRow] = await tx
        .select()
        .from(orgUnits)
        .where(eq(orgUnits.id, id))
        .for("update")
        .limit(1);
      if (!deletedRow || !deletedRow.deletedAt) {
        throw new NotFoundError("واحد سازمانی بایگانی‌شده یافت نشد.");
      }

      const conflict = await tx
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(
          and(
            eq(orgUnits.unitCode, deletedRow.unitCode),
            isNull(orgUnits.deletedAt),
            ne(orgUnits.id, id)
          )
        )
        .limit(1);
      if (conflict.length > 0) {
        throw new ConflictError(
          "امکان بازیابی وجود ندارد؛ واحد سازمانی فعالی با همین کد ثبت شده است."
        );
      }

      const [row] = await tx
        .update(orgUnits)
        .set({
          deletedAt: null,
          deletedBy: null,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(orgUnits.id, id))
        .returning();

      return row;
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "امکان بازیابی وجود ندارد؛ واحد سازمانی فعالی با همین کد ثبت شده است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "org_unit.restore",
    module: "org_units",
    entityId: restored.id,
    metadata: { unitCode: restored.unitCode, name: restored.name },
    ipAddress,
  });

  return restored;
}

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

        // Claim a matching legacy row created without positionId for singleton-position roles (e.g. principal).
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
