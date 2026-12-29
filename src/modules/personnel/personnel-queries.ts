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
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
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
} from "@/core/normalization";
import { NotFoundError, requirePermission } from "@/core/rbac/permissions";
import {
  PERSONNEL_SELECTABLE_COLUMNS,
  PERSONNEL_SUMMARY_FIELDS,
  type ListPersonnelFilters,
} from "./personnel-shared";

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
