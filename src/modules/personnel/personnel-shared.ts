import { eq, inArray } from "drizzle-orm";
import type { DbTransaction } from "@/core/db";
import {
  personnel,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import {
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";
import { NotFoundError, ValidationError } from "@/core/rbac/permissions";
import type { RoleType } from "./internal";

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

export function normalizeAndValidateNationalCode(raw: string): string {
  const check = validateIranianNationalCode(raw);
  if (!check.valid) {
    throw new ValidationError("کد ملی واردشده معتبر نیست.");
  }
  return check.normalized;
}

export function normalizeAndValidateMobile(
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
export function sameAsStored(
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

export async function validatePersonnelReferences(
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
