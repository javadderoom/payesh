import { and, eq } from "drizzle-orm";
import type { DbTransaction } from "@/core/db";
import {
  assignments,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import type { AssignmentStatus } from "@/core/domain-constants";
import { NotFoundError, ValidationError } from "@/core/rbac/permissions";
import type { RoleType } from "./internal";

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

export async function resolveAssignmentRoleSpec(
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

export function validateAssignmentHoursAndDates(input: {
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
