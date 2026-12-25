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
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db, type DbTransaction } from "@/core/db";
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
import { parseOrThrow, type RoleType } from "./internal";
import { createPersonnelSchema, updatePersonnelSchema } from "./validators";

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
  email: personnel.email,
  postalCode: personnel.postalCode,
  address: personnel.address,
  birthDate: personnel.birthDate,
  hireDate: personnel.hireDate,
  retirementDate: personnel.retirementDate,
  destinationOrgUnit: personnel.destinationOrgUnit,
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

/**
 * Whether a parsed form value already matches the stored row. Types differ on
 * purpose (dates, numeric strings, arrays), so compare each shape properly.
 */
function sameAsStored(
  field: string,
  incoming: unknown,
  stored: unknown
): boolean {
  if (incoming === undefined) return true;
  if (incoming === null) return stored === null || stored === undefined;
  if (field === "birthDate" || field === "hireDate" || field === "retirementDate") {
    return (
      incoming instanceof Date &&
      stored instanceof Date &&
      incoming.getTime() === stored.getTime()
    );
  }
  if (field === "defaultObligatedHours") {
    return stored !== null && stored !== undefined && Number(stored) === incoming;
  }
  if (Array.isArray(incoming) && Array.isArray(stored)) {
    return (
      incoming.length === stored.length &&
      incoming.every((value) => stored.includes(value))
    );
  }
  return incoming === stored;
}

async function validatePersonnelReferences(
  tx: DbTransaction,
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

/** List personnel records with allowlisted column projection and normalized search. */
export async function listPersonnel(
  actor: SessionUser | null | undefined,
  filters: ListPersonnelFilters = {}
) {
  requirePermission(actor, "personnel:view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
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

  // Only fields the user actually filled are manual edits: Zod defaults and
  // empty optional fields (submitted as null by the form) are not.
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

      // The edit form submits every field, so only values that differ from the
      // stored row are manual edits; untouched fields stay importable.
      const changedFields = Object.entries(data)
        .filter(([key, val]) => {
          if (val === undefined || key === "extraData") return false;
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
