import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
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
  personnelQualifiedDisciplines,
  personnelYearlyProfiles,
  positionCatalog,
  teachingDisciplines,
  users,
} from "@/core/db/schema";
import {
  escapeIlikePattern,
  normalizeDigits,
  normalizePersianText,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import {
  createAssignmentSchema,
  createPersonnelSchema,
  PERSONNEL_ROLE_TYPES,
  updateAssignmentSchema,
  updatePersonnelSchema,
  upsertYearlyProfileSchema,
} from "./validators";

type RoleType = (typeof PERSONNEL_ROLE_TYPES)[number];

export const PERSONNEL_SELECTABLE_COLUMNS = {
  id: personnel.id,
  nationalCode: personnel.nationalCode,
  personnelCode: personnel.personnelCode,
  firstName: personnel.firstName,
  lastName: personnel.lastName,
  fatherName: personnel.fatherName,
  gender: personnel.gender,
  staffCategory: personnel.staffCategory,
  employmentType: personnel.employmentType,
  employmentStatus: personnel.employmentStatus,
  currentStatus: personnel.currentStatus,
  employmentState: personnel.employmentState,
  payrollStatus: personnel.payrollStatus,
  mobile: personnel.mobile,
  phone: personnel.phone,
  birthDate: personnel.birthDate,
  serviceYears: personnel.serviceYears,
  serviceMonths: personnel.serviceMonths,
  serviceDays: personnel.serviceDays,
  degree: personnel.degree,
  studyField: personnel.studyField,
  occupationalCategory: personnel.occupationalCategory,
  primaryJobFamily: personnel.primaryJobFamily,
  currentJobFamily: personnel.currentJobFamily,
  teachingJobFamily: personnel.teachingJobFamily,
  primaryPostTitle: personnel.primaryPostTitle,
  educationalPostTitle: personnel.educationalPostTitle,
  primaryPositionId: personnel.primaryPositionId,
  primaryDisciplineId: personnel.primaryDisciplineId,
  currentDisciplineId: personnel.currentDisciplineId,
  defaultObligatedHours: personnel.defaultObligatedHours,
  qualifiedRoles: personnel.qualifiedRoles,
  createdAt: personnel.createdAt,
  updatedAt: personnel.updatedAt,
} as const;

export type PersonnelField = keyof typeof PERSONNEL_SELECTABLE_COLUMNS;

export const PERSONNEL_SUMMARY_FIELDS: readonly PersonnelField[] = [
  "id",
  "nationalCode",
  "personnelCode",
  "firstName",
  "lastName",
  "staffCategory",
  "employmentType",
  "employmentStatus",
  "currentStatus",
  "employmentState",
  "mobile",
  "primaryPositionId",
  "primaryDisciplineId",
  "currentDisciplineId",
  "defaultObligatedHours",
];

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

export interface ListPersonnelFilters {
  search?: string;
  staffCategory?: "school_staff" | "admin_staff" | "both";
  employmentStatus?: string;
  currentStatus?: string;
  employmentState?: string;
  disciplineId?: string;
  qualifiedRole?: RoleType;
  includeDeleted?: boolean;
  fields?: readonly PersonnelField[];
  page?: number;
  pageSize?: number;
}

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

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(res.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  }
  return res.data;
}

function normalizeAndValidateNationalCode(raw: string): string {
  const check = validateIranianNationalCode(raw);
  if (!check.valid) {
    throw new ValidationError("کد ملی واردشده معتبر نیست.");
  }
  return check.normalized;
}

function normalizeAndValidateMobile(
  raw: string | null | undefined
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw.trim() === "") return null;
  const check = validateIranianMobile(raw);
  if (!check.valid) {
    throw new ValidationError("شماره همراه باید در قالب 09xxxxxxxxx باشد.");
  }
  return check.normalized;
}

async function validatePersonnelReferences(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  refs: {
    primaryPositionId?: string | null;
    primaryDisciplineId?: string | null;
    currentDisciplineId?: string | null;
    qualifiedDisciplineIds?: readonly string[];
  }
): Promise<string[]> {
  if (refs.primaryPositionId) {
    const [pos] = await tx
      .select({ id: positionCatalog.id })
      .from(positionCatalog)
      .where(eq(positionCatalog.id, refs.primaryPositionId))
      .limit(1);
    if (!pos) throw new NotFoundError("سمت پایه انتخاب‌شده یافت نشد.");
  }

  const singleDisciplineIds = [
    refs.primaryDisciplineId,
    refs.currentDisciplineId,
  ].filter((id): id is string => Boolean(id));
  const uniqueQualIds = Array.from(new Set(refs.qualifiedDisciplineIds ?? []));
  const allDisciplineIds = Array.from(
    new Set([...singleDisciplineIds, ...uniqueQualIds])
  );

  if (allDisciplineIds.length > 0) {
    const found = await tx
      .select({ id: teachingDisciplines.id })
      .from(teachingDisciplines)
      .where(inArray(teachingDisciplines.id, allDisciplineIds));
    const foundSet = new Set(found.map((d) => d.id));
    for (const id of allDisciplineIds) {
      if (!foundSet.has(id)) {
        throw new NotFoundError("یک یا چند رشته تدریس انتخاب‌شده یافت نشد.");
      }
    }
  }

  return uniqueQualIds;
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

/** List personnel records with allowlisted column projection and normalized search. */
export async function listPersonnel(
  actor: SessionUser | null | undefined,
  filters: ListPersonnelFilters = {}
) {
  requirePermission(actor, "personnel:view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conditions: SQL[] = [];
  if (!filters.includeDeleted) {
    conditions.push(isNull(personnel.deletedAt));
  }
  if (filters.staffCategory) {
    conditions.push(eq(personnel.staffCategory, filters.staffCategory));
  }
  if (filters.employmentStatus) {
    conditions.push(
      eq(personnel.employmentStatus, normalizePersianText(filters.employmentStatus))
    );
  }
  if (filters.currentStatus) {
    conditions.push(
      eq(personnel.currentStatus, normalizePersianText(filters.currentStatus))
    );
  }
  if (filters.employmentState) {
    conditions.push(
      eq(personnel.employmentState, normalizePersianText(filters.employmentState))
    );
  }
  if (filters.qualifiedRole) {
    conditions.push(
      sql`${personnel.qualifiedRoles} @> ARRAY[${filters.qualifiedRole}]::text[]`
    );
  }
  if (filters.disciplineId) {
    const discId = filters.disciplineId;
    conditions.push(
      or(
        eq(personnel.primaryDisciplineId, discId),
        eq(personnel.currentDisciplineId, discId),
        exists(
          db
            .select({ id: personnelQualifiedDisciplines.teachingDisciplineId })
            .from(personnelQualifiedDisciplines)
            .where(
              and(
                eq(personnelQualifiedDisciplines.personnelId, personnel.id),
                eq(personnelQualifiedDisciplines.teachingDisciplineId, discId)
              )
            )
        )
      )!
    );
  }
  if (filters.search) {
    const cleanText = normalizePersianText(filters.search);
    if (cleanText) {
      const escapedText = escapeIlikePattern(cleanText);
      const escapedDigits = escapeIlikePattern(normalizeDigits(cleanText));
      conditions.push(
        or(
          ilike(personnel.firstName, `%${escapedText}%`),
          ilike(personnel.lastName, `%${escapedText}%`),
          ilike(
            sql`${personnel.firstName} || ' ' || ${personnel.lastName}`,
            `%${escapedText}%`
          ),
          ilike(personnel.nationalCode, `%${escapedDigits}%`),
          ilike(personnel.personnelCode, `%${escapedDigits}%`),
          ilike(personnel.primaryPostTitle, `%${escapedText}%`),
          ilike(personnel.studyField, `%${escapedText}%`)
        )!
      );
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const projection = pickColumns(
    PERSONNEL_SELECTABLE_COLUMNS,
    filters.fields,
    PERSONNEL_SUMMARY_FIELDS
  );

  const [countRows, items] = await Promise.all([
    db.select({ total: count() }).from(personnel).where(whereClause),
    db
      .select(projection)
      .from(personnel)
      .where(whereClause)
      .orderBy(asc(personnel.lastName), asc(personnel.firstName))
      .limit(pageSize)
      .offset(offset),
  ]);

  return {
    items: items as unknown as Array<
      Partial<typeof personnel.$inferSelect> & { id: string }
    >,
    total: Number(countRows[0]?.total ?? 0),
    page,
    pageSize,
  };
}

/** Fetch full personnel detail, record `personnel.view` usage audit log, and resolve related records. */
export async function getPersonnelDetail(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:view");

  const [detailRow] = await db
    .select({
      person: personnel,
      primaryPositionTitle: positionCatalog.title,
    })
    .from(personnel)
    .leftJoin(
      positionCatalog,
      eq(personnel.primaryPositionId, positionCatalog.id)
    )
    .where(and(eq(personnel.id, id), isNull(personnel.deletedAt)))
    .limit(1);

  if (!detailRow) {
    throw new NotFoundError("پرونده پرسنلی یافت نشد.");
  }
  const person = detailRow.person;

  const userIds = Array.from(
    new Set([person.createdBy, person.updatedBy].filter((v): v is string => Boolean(v)))
  );
  const discIds = Array.from(
    new Set(
      [person.primaryDisciplineId, person.currentDisciplineId].filter(
        (v): v is string => Boolean(v)
      )
    )
  );

  const [
    actorRows,
    disciplineRows,
    qualifiedDisciplinesRows,
    yearlyProfileRows,
    assignmentRows,
  ] = await Promise.all([
    userIds.length > 0
      ? db
          .select({ id: users.id, fullName: users.fullName })
          .from(users)
          .where(inArray(users.id, userIds))
      : Promise.resolve([]),
    discIds.length > 0
      ? db
          .select({ id: teachingDisciplines.id, name: teachingDisciplines.name })
          .from(teachingDisciplines)
          .where(inArray(teachingDisciplines.id, discIds))
      : Promise.resolve([]),
    db
      .select({
        id: teachingDisciplines.id,
        code: teachingDisciplines.code,
        name: teachingDisciplines.name,
      })
      .from(personnelQualifiedDisciplines)
      .innerJoin(
        teachingDisciplines,
        eq(personnelQualifiedDisciplines.teachingDisciplineId, teachingDisciplines.id)
      )
      .where(eq(personnelQualifiedDisciplines.personnelId, id))
      .orderBy(asc(teachingDisciplines.name)),
    db
      .select({
        id: personnelYearlyProfiles.id,
        academicYearId: personnelYearlyProfiles.academicYearId,
        academicYearCode: academicYears.code,
        academicYearTitle: academicYears.title,
        obligatedHoursTarget: personnelYearlyProfiles.obligatedHoursTarget,
        reductionReason: personnelYearlyProfiles.reductionReason,
        notes: personnelYearlyProfiles.notes,
        updatedAt: personnelYearlyProfiles.updatedAt,
      })
      .from(personnelYearlyProfiles)
      .innerJoin(
        academicYears,
        eq(personnelYearlyProfiles.academicYearId, academicYears.id)
      )
      .where(
        and(
          eq(personnelYearlyProfiles.personnelId, id),
          isNull(personnelYearlyProfiles.deletedAt)
        )
      )
      .orderBy(desc(academicYears.code)),
    db
      .select({
        id: assignments.id,
        academicYearId: assignments.academicYearId,
        academicYearCode: academicYears.code,
        orgUnitId: assignments.orgUnitId,
        orgUnitCode: orgUnits.unitCode,
        orgUnitName: orgUnits.name,
        roleType: assignments.roleType,
        positionId: assignments.positionId,
        positionTitle: positionCatalog.title,
        teachingDisciplineId: assignments.teachingDisciplineId,
        disciplineName: teachingDisciplines.name,
        decreeNumber: assignments.decreeNumber,
        obligatedHours: assignments.obligatedHours,
        nonObligatedHours: assignments.nonObligatedHours,
        status: assignments.status,
        startDate: assignments.startDate,
        endDate: assignments.endDate,
        notes: assignments.notes,
        updatedAt: assignments.updatedAt,
      })
      .from(assignments)
      .innerJoin(academicYears, eq(assignments.academicYearId, academicYears.id))
      .innerJoin(orgUnits, eq(assignments.orgUnitId, orgUnits.id))
      .leftJoin(positionCatalog, eq(assignments.positionId, positionCatalog.id))
      .leftJoin(
        teachingDisciplines,
        eq(assignments.teachingDisciplineId, teachingDisciplines.id)
      )
      .where(and(eq(assignments.personnelId, id), isNull(assignments.deletedAt)))
      .orderBy(desc(academicYears.code), asc(orgUnits.name)),
    logAuditEvent({
      actorId: actor.id,
      action: "personnel.view",
      module: "personnel",
      entityId: id,
      metadata: {
        nationalCode: person.nationalCode,
        fullName: `${person.firstName} ${person.lastName}`,
      },
      ipAddress,
    }),
  ]);

  const actorNames = new Map(actorRows.map((u) => [u.id, u.fullName]));
  const discNames = new Map(disciplineRows.map((d) => [d.id, d.name]));

  return {
    ...person,
    createdByName: person.createdBy ? (actorNames.get(person.createdBy) ?? null) : null,
    updatedByName: person.updatedBy ? (actorNames.get(person.updatedBy) ?? null) : null,
    primaryPositionTitle: detailRow.primaryPositionTitle ?? null,
    primaryDisciplineName: person.primaryDisciplineId
      ? (discNames.get(person.primaryDisciplineId) ?? null)
      : null,
    currentDisciplineName: person.currentDisciplineId
      ? (discNames.get(person.currentDisciplineId) ?? null)
      : null,
    qualifiedDisciplines: qualifiedDisciplinesRows,
    yearlyProfiles: yearlyProfileRows,
    assignments: assignmentRows,
  };
}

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

  // Only fields the user actually sent are manual edits; Zod defaults are not.
  const editedFields = Object.entries(input as Record<string, unknown>)
    .filter(([key, val]) => {
      if (val === undefined || key === "extraData") return false;
      if (Array.isArray(val) && val.length === 0) return false;
      return true;
    })
    .map(([key]) => key);

  const created = await db
    .transaction(async (tx) => {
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
          birthDate: data.birthDate ?? null,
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
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "پرسنلی با این کد ملی یا شماره پرسنلی از قبل وجود دارد."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "personnel.create",
    module: "personnel",
    entityId: created.id,
    metadata: {
      nationalCode: created.nationalCode,
      fullName: `${created.firstName} ${created.lastName}`,
    },
    ipAddress,
  });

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

  const changedFields = Object.entries(data)
    .filter(([key, val]) => val !== undefined && key !== "extraData")
    .map(([key]) => key);

  const { existing, updated } = await db
    .transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(personnel)
        .where(and(eq(personnel.id, id), isNull(personnel.deletedAt)))
        .for("update")
        .limit(1);
      if (!current) {
        throw new NotFoundError("پرونده پرسنلی یافت نشد.");
      }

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
          ...(data.birthDate !== undefined ? { birthDate: data.birthDate } : {}),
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

      return { existing: current, updated: saved };
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "پرسنل دیگری با این کد ملی یا شماره پرسنلی فعال است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "personnel.update",
    module: "personnel",
    entityId: updated.id,
    metadata: {
      changedFields,
      before: {
        currentDisciplineId: existing.currentDisciplineId,
        currentJobFamily: existing.currentJobFamily,
        employmentStatus: existing.employmentStatus,
      },
      after: {
        currentDisciplineId: updated.currentDisciplineId,
        currentJobFamily: updated.currentJobFamily,
        employmentStatus: updated.employmentStatus,
      },
    },
    ipAddress,
  });

  return updated;
}

/** Soft-delete a personnel profile while preserving historical assignments and audit logs. */
export async function softDeletePersonnel(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  const existing = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(personnel)
      .where(and(eq(personnel.id, id), isNull(personnel.deletedAt)))
      .for("update")
      .limit(1);
    if (!row) {
      throw new NotFoundError("پرونده پرسنلی یافت نشد.");
    }

    const activeAssigns = await tx
      .select({ id: assignments.id })
      .from(assignments)
      .where(
        and(
          eq(assignments.personnelId, id),
          eq(assignments.status, "active"),
          isNull(assignments.deletedAt)
        )
      )
      .limit(1);
    if (activeAssigns.length > 0) {
      throw new ConflictError(
        "امکان بایگانی پرسنل دارای ابلاغ فعال وجود ندارد؛ ابتدا ابلاغ‌ها را پایان دهید یا حذف کنید."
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
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "personnel.delete",
    module: "personnel",
    entityId: id,
    metadata: {
      nationalCode: existing.nationalCode,
      fullName: `${existing.firstName} ${existing.lastName}`,
    },
    ipAddress,
  });
}

/** Restore a soft-deleted personnel profile if no active nationalCode/personnelCode conflict exists. */
export async function restorePersonnel(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");

  const restored = await db
    .transaction(async (tx) => {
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
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "امکان بازیابی وجود ندارد؛ پرسنل فعالی با همین کد ملی یا شماره پرسنلی ثبت شده است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "personnel.restore",
    module: "personnel",
    entityId: restored.id,
    metadata: {
      nationalCode: restored.nationalCode,
      fullName: `${restored.firstName} ${restored.lastName}`,
    },
    ipAddress,
  });

  return restored;
}

/** Set or update a personnel's yearly effective obligated hours without altering defaultObligatedHours. */
export async function upsertPersonnelYearlyProfile(
  actor: SessionUser | null | undefined,
  input: z.input<typeof upsertYearlyProfileSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(upsertYearlyProfileSchema, input);

  const { record, existingBefore } = await db
    .transaction(async (tx) => {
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

      const [existing] = await tx
        .select()
        .from(personnelYearlyProfiles)
        .where(
          and(
            eq(personnelYearlyProfiles.academicYearId, data.academicYearId),
            eq(personnelYearlyProfiles.personnelId, data.personnelId),
            isNull(personnelYearlyProfiles.deletedAt)
          )
        )
        .for("update")
        .limit(1);

      const now = new Date();
      if (existing) {
        const [updated] = await tx
          .update(personnelYearlyProfiles)
          .set({
            obligatedHoursTarget: data.obligatedHoursTarget.toFixed(2),
            reductionReason:
              data.reductionReason !== undefined
                ? data.reductionReason
                : existing.reductionReason,
            notes: data.notes !== undefined ? data.notes : existing.notes,
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(personnelYearlyProfiles.id, existing.id))
          .returning();

        return { record: updated, existingBefore: existing };
      }

      const [created] = await tx
        .insert(personnelYearlyProfiles)
        .values({
          academicYearId: data.academicYearId,
          personnelId: data.personnelId,
          obligatedHoursTarget: data.obligatedHoursTarget.toFixed(2),
          reductionReason: data.reductionReason ?? null,
          notes: data.notes ?? null,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return { record: created, existingBefore: null };
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "پروفایل موظفی سالانه برای این پرسنل و سال تحصیلی قبلاً ثبت شده است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: existingBefore
      ? "personnel_yearly_profile.update"
      : "personnel_yearly_profile.create",
    module: "personnel",
    entityId: record.id,
    metadata: {
      academicYearId: data.academicYearId,
      personnelId: data.personnelId,
      beforeHours: existingBefore?.obligatedHoursTarget ?? null,
      afterHours: record.obligatedHoursTarget,
    },
    ipAddress,
  });

  return record;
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
