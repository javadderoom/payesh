import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/core/db";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  personnelQualifiedDisciplines,
  personnelYearlyProfiles,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
} from "@/core/db/schema";

export async function selectWorkbenchAcademicYear(academicYearId?: string) {
  const yearRows = academicYearId
    ? await db
        .select({
          id: academicYears.id,
          code: academicYears.code,
          title: academicYears.title,
          isCurrent: academicYears.isCurrent,
        })
        .from(academicYears)
        .where(eq(academicYears.id, academicYearId))
        .limit(1)
    : await db
        .select({
          id: academicYears.id,
          code: academicYears.code,
          title: academicYears.title,
          isCurrent: academicYears.isCurrent,
        })
        .from(academicYears)
        .orderBy(desc(academicYears.isCurrent), desc(academicYears.code))
        .limit(1);

  return yearRows[0] ?? null;
}

export async function loadWorkbenchRawData(academicYearId: string) {
  const [
    needRows,
    currentYearAssignments,
    historicalAssignments,
    personnelRows,
    qualifiedDiscRows,
    yearlyProfileRows,
    allUnitsRows,
    allPositionsRows,
    allDisciplinesRows,
  ] = await Promise.all([
    db
      .select({
        orgUnitId: unitStaffingNeeds.orgUnitId,
        roleType: unitStaffingNeeds.roleType,
        positionId: unitStaffingNeeds.positionId,
        teachingDisciplineId: unitStaffingNeeds.teachingDisciplineId,
        disciplineKey: unitStaffingNeeds.disciplineKey,
        requiredHours: unitStaffingNeeds.requiredHours,
      })
      .from(unitStaffingNeeds)
      .innerJoin(
        orgUnits,
        and(eq(unitStaffingNeeds.orgUnitId, orgUnits.id), isNull(orgUnits.deletedAt))
      )
      .where(
        and(
          eq(unitStaffingNeeds.academicYearId, academicYearId),
          isNull(unitStaffingNeeds.deletedAt)
        )
      ),
    db
      .select({
        id: assignments.id,
        academicYearId: assignments.academicYearId,
        personnelId: assignments.personnelId,
        orgUnitId: assignments.orgUnitId,
        roleType: assignments.roleType,
        positionId: assignments.positionId,
        teachingDisciplineId: assignments.teachingDisciplineId,
        disciplineKey: assignments.disciplineKey,
        decreeNumber: assignments.decreeNumber,
        obligatedHours: assignments.obligatedHours,
        nonObligatedHours: assignments.nonObligatedHours,
        status: assignments.status,
        notes: assignments.notes,
        extraData: assignments.extraData,
        updatedAt: assignments.updatedAt,
      })
      .from(assignments)
      .innerJoin(
        orgUnits,
        and(eq(assignments.orgUnitId, orgUnits.id), isNull(orgUnits.deletedAt))
      )
      .innerJoin(
        personnel,
        and(eq(assignments.personnelId, personnel.id), isNull(personnel.deletedAt))
      )
      .where(
        and(
          eq(assignments.academicYearId, academicYearId),
          inArray(assignments.status, ["active", "draft"]),
          isNull(assignments.deletedAt)
        )
      ),
    db
      .selectDistinct({
        personnelId: assignments.personnelId,
        roleType: assignments.roleType,
        teachingDisciplineId: assignments.teachingDisciplineId,
      })
      .from(assignments)
      .where(
        and(
          inArray(assignments.status, ["active", "transferred", "ended"]),
          isNull(assignments.deletedAt)
        )
      ),
    db
      .select({
        id: personnel.id,
        nationalCode: personnel.nationalCode,
        personnelCode: personnel.personnelCode,
        firstName: personnel.firstName,
        lastName: personnel.lastName,
        gender: personnel.gender,
        employmentStatus: personnel.employmentStatus,
        currentStatus: personnel.currentStatus,
        primaryPositionId: personnel.primaryPositionId,
        primaryPostTitle: personnel.primaryPostTitle,
        teachingJobFamily: personnel.teachingJobFamily,
        primaryDisciplineId: personnel.primaryDisciplineId,
        currentDisciplineId: personnel.currentDisciplineId,
        defaultObligatedHours: personnel.defaultObligatedHours,
        serviceYears: personnel.serviceYears,
        qualifiedRoles: personnel.qualifiedRoles,
      })
      .from(personnel)
      .where(isNull(personnel.deletedAt))
      .orderBy(asc(personnel.lastName), asc(personnel.firstName)),
    db
      .select({
        personnelId: personnelQualifiedDisciplines.personnelId,
        teachingDisciplineId: personnelQualifiedDisciplines.teachingDisciplineId,
      })
      .from(personnelQualifiedDisciplines),
    db
      .select({
        personnelId: personnelYearlyProfiles.personnelId,
        obligatedHoursTarget: personnelYearlyProfiles.obligatedHoursTarget,
      })
      .from(personnelYearlyProfiles)
      .where(
        and(
          eq(personnelYearlyProfiles.academicYearId, academicYearId),
          isNull(personnelYearlyProfiles.deletedAt)
        )
      ),
    db
      .select({
        id: orgUnits.id,
        unitCode: orgUnits.unitCode,
        name: orgUnits.name,
        unitType: orgUnits.unitType,
        unitSubtype: orgUnits.unitSubtype,
        educationLevel: orgUnits.educationLevel,
        genderType: orgUnits.genderType,
        governanceType: orgUnits.governanceType,
        annexStatus: orgUnits.annexStatus,
        studentCount: orgUnits.studentCount,
        isPoolUnit: orgUnits.isPoolUnit,
      })
      .from(orgUnits)
      .where(isNull(orgUnits.deletedAt)),
    db
      .select({
        id: positionCatalog.id,
        title: positionCatalog.title,
        roleType: positionCatalog.roleType,
      })
      .from(positionCatalog),
    db
      .select({
        id: teachingDisciplines.id,
        name: teachingDisciplines.name,
      })
      .from(teachingDisciplines),
  ]);

  return {
    needRows,
    currentYearAssignments,
    historicalAssignments,
    personnelRows,
    qualifiedDiscRows,
    yearlyProfileRows,
    allUnitsRows,
    allPositionsRows,
    allDisciplinesRows,
  };
}

export type WorkbenchRawData = Awaited<ReturnType<typeof loadWorkbenchRawData>>;
