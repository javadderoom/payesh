import { and, eq, isNull } from "drizzle-orm";
import type { DbTransaction } from "@/core/db";
import {
  assignments,
  orgUnits,
  personnel,
  positionCatalog,
  unitStaffingNeeds,
} from "@/core/db/schema";
import { compactHrmCatalogKey, inferHrmPositionSpec } from "./hrm-catalogs";
import {
  cleanCode,
  type ParsedNeedInput,
  type ParsedSignifInput,
  type ParsedUnitInput,
} from "./org-unit-import-types";

type OrgUnitRow = typeof orgUnits.$inferSelect;
type NeedRow = typeof unitStaffingNeeds.$inferSelect;
type AssignmentRow = typeof assignments.$inferSelect;

export function findExistingUnit(
  incoming: ParsedUnitInput,
  byExtKey: Map<string, OrgUnitRow>,
  byCode: Map<string, OrgUnitRow>
): OrgUnitRow | undefined {
  if (incoming.externalKey) {
    const byExt = byExtKey.get(incoming.externalKey);
    if (byExt) return byExt;
  }
  return byCode.get(incoming.unitCode);
}

function unitSourceChanges(
  incoming: ParsedUnitInput,
  existing: OrgUnitRow,
  isFullFormat: boolean
): Record<string, unknown> {
  const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
  const changes: Record<string, unknown> = {};

  const put = (field: string, nextVal: unknown, curVal: unknown) => {
    if (overrides.has(field)) return;
    if (nextVal === null || nextVal === undefined) return;
    if (nextVal === curVal) return;
    changes[field] = nextVal;
  };

  put("externalKey", incoming.externalKey, existing.externalKey);
  put("unitCode", incoming.unitCode, existing.unitCode);
  put("name", incoming.name, existing.name);
  put("educationLevel", incoming.educationLevel, existing.educationLevel);
  put("activityStatus", incoming.activityStatus, existing.activityStatus);
  put("isActive", incoming.isActive, existing.isActive);

  if (!isFullFormat) {
    put("parentUnitCode", incoming.parentUnitCode, existing.parentUnitCode);
    put("unitType", incoming.unitType, existing.unitType);
    put("unitSubtype", incoming.unitSubtype, existing.unitSubtype);
    put("province", incoming.province, existing.province);
    put("district", incoming.district, existing.district);
    put("modality", incoming.modality, existing.modality);
    put("subModality", incoming.subModality, existing.subModality);
    put("dependencyParentKey", incoming.dependencyParentKey, existing.dependencyParentKey);
    put("genderType", incoming.genderType, existing.genderType);
    put("shiftType", incoming.shiftType, existing.shiftType);
    put("subShiftType", incoming.subShiftType, existing.subShiftType);
    put("locationType", incoming.locationType, existing.locationType);
    put("annexStatus", incoming.annexStatus, existing.annexStatus);
    put("governanceType", incoming.governanceType, existing.governanceType);
    put("schoolGrade", incoming.schoolGrade, existing.schoolGrade);
    put("complexType", incoming.complexType, existing.complexType);
    put("studentCountTotal", incoming.studentCountTotal, existing.studentCountTotal);
    put("studentCount", incoming.studentCount, existing.studentCount);
    put("dormStudentCount", incoming.dormStudentCount, existing.dormStudentCount);
    put("inclusiveStudentCount", incoming.inclusiveStudentCount, existing.inclusiveStudentCount);
    put("labCount", incoming.labCount, existing.labCount);
    put("workshopCount", incoming.workshopCount, existing.workshopCount);
    put("siteComputerCount", incoming.siteComputerCount, existing.siteComputerCount);
    put("kitchenCount", incoming.kitchenCount, existing.kitchenCount);
    put("diningHallCount", incoming.diningHallCount, existing.diningHallCount);
    put("janitorRoomCount", incoming.janitorRoomCount, existing.janitorRoomCount);
    put("classroomCount", incoming.classroomCount, existing.classroomCount);
    put("computerRoomCount", incoming.computerRoomCount, existing.computerRoomCount);
    put("isShahed", incoming.isShahed, existing.isShahed);
    put("isQuranic", incoming.isQuranic, existing.isQuranic);
  }

  return changes;
}

export async function upsertOrgUnitsAndAnnexLinks(
  tx: DbTransaction,
  params: {
    units: ParsedUnitInput[];
    isFullFormat: boolean;
    runId: string;
    actorId: string;
  }
) {
  const existingUnits = await tx
    .select()
    .from(orgUnits)
    .where(isNull(orgUnits.deletedAt));
  const unitByExtKey = new Map<string, OrgUnitRow>();
  const unitByCode = new Map<string, OrgUnitRow>();
  for (const u of existingUnits) {
    if (u.externalKey) unitByExtKey.set(u.externalKey.toLowerCase(), u);
    unitByCode.set(u.unitCode, u);
  }

  let unitsInserted = 0;
  let unitsUpdated = 0;
  let unitsSkipped = 0;

  for (const incoming of params.units) {
    const existing = findExistingUnit(incoming, unitByExtKey, unitByCode);
    if (!existing) {
      const [created] = await tx
        .insert(orgUnits)
        .values({
          externalKey: incoming.externalKey,
          dependencyParentKey: incoming.dependencyParentKey,
          unitCode: incoming.unitCode,
          parentUnitCode: incoming.parentUnitCode,
          name: incoming.name,
          unitType: incoming.unitType,
          unitSubtype: incoming.unitSubtype,
          province: incoming.province,
          district: incoming.district,
          educationLevel: incoming.educationLevel,
          modality: incoming.modality,
          subModality: incoming.subModality,
          genderType: incoming.genderType,
          shiftType: incoming.shiftType,
          subShiftType: incoming.subShiftType,
          locationType: incoming.locationType,
          annexStatus: incoming.annexStatus,
          governanceType: incoming.governanceType,
          schoolGrade: incoming.schoolGrade,
          complexType: incoming.complexType,
          activityStatus: incoming.activityStatus,
          isActive: incoming.isActive,
          studentCountTotal: incoming.studentCountTotal ?? 0,
          studentCount: incoming.studentCount ?? 0,
          dormStudentCount: incoming.dormStudentCount ?? 0,
          inclusiveStudentCount: incoming.inclusiveStudentCount ?? 0,
          labCount: incoming.labCount ?? 0,
          workshopCount: incoming.workshopCount ?? 0,
          siteComputerCount: incoming.siteComputerCount ?? 0,
          kitchenCount: incoming.kitchenCount ?? 0,
          diningHallCount: incoming.diningHallCount ?? 0,
          janitorRoomCount: incoming.janitorRoomCount ?? 0,
          classroomCount: incoming.classroomCount ?? 0,
          computerRoomCount: incoming.computerRoomCount ?? 0,
          isShahed: incoming.isShahed ?? false,
          isQuranic: incoming.isQuranic ?? false,
          sourceMeta: {
            sourceType: "automated_connector",
            manualOverrides: [],
            lastRunId: params.runId,
          },
          createdBy: params.actorId,
          updatedBy: params.actorId,
        })
        .returning();
      if (created.externalKey) {
        unitByExtKey.set(created.externalKey.toLowerCase(), created);
      }
      unitByCode.set(created.unitCode, created);
      unitsInserted += 1;
      continue;
    }

    const changes = unitSourceChanges(incoming, existing, params.isFullFormat);
    if (Object.keys(changes).length === 0) {
      unitsSkipped += 1;
      continue;
    }

    const [saved] = await tx
      .update(orgUnits)
      .set({
        ...changes,
        sourceMeta: {
          ...(existing.sourceMeta ?? {
            sourceType: "automated_connector",
            manualOverrides: [],
          }),
          lastRunId: params.runId,
        },
        updatedAt: new Date(),
        updatedBy: params.actorId,
      })
      .where(eq(orgUnits.id, existing.id))
      .returning();
    if (saved.externalKey) {
      unitByExtKey.set(saved.externalKey.toLowerCase(), saved);
    }
    unitByCode.set(saved.unitCode, saved);
    unitsUpdated += 1;
  }

  for (const unitRow of unitByExtKey.values()) {
    if (!unitRow.dependencyParentKey) continue;
    const overrides = new Set(unitRow.sourceMeta?.manualOverrides ?? []);
    if (overrides.has("parentSchoolId")) continue;
    const parentRow = unitByExtKey.get(unitRow.dependencyParentKey.toLowerCase());
    if (parentRow && parentRow.id !== unitRow.id && unitRow.parentSchoolId !== parentRow.id) {
      await tx
        .update(orgUnits)
        .set({ parentSchoolId: parentRow.id })
        .where(eq(orgUnits.id, unitRow.id));
      unitRow.parentSchoolId = parentRow.id;
    }
  }

  return { unitByExtKey, unitByCode, unitsInserted, unitsUpdated, unitsSkipped };
}

export async function upsertStaffingNeeds(
  tx: DbTransaction,
  params: {
    needs: ParsedNeedInput[];
    yearId: string;
    runId: string;
    actorId: string;
    unitByExtKey: Map<string, OrgUnitRow>;
    unitByCode: Map<string, OrgUnitRow>;
    positionIdByTitle: Map<string, string>;
    positionRoleById: Map<string, (typeof positionCatalog.$inferSelect)["roleType"]>;
    disciplineIdByCompact: Map<string, string>;
  }
) {
  let needsInserted = 0;
  let needsUpdated = 0;
  let needsSkipped = 0;

  const existingNeeds = await tx
    .select()
    .from(unitStaffingNeeds)
    .where(
      and(
        eq(unitStaffingNeeds.academicYearId, params.yearId),
        isNull(unitStaffingNeeds.deletedAt)
      )
    );
  const needByExtKey = new Map<string, NeedRow>();
  const manualNeedByNaturalKey = new Map<string, NeedRow>();
  const naturalNeedKey = (
    orgUnitId: string,
    roleType: string,
    positionId: string | null,
    disciplineId: string | null
  ) => `${orgUnitId}::${roleType}::${positionId ?? ""}::${disciplineId ?? ""}`;
  for (const n of existingNeeds) {
    if (n.externalKey) {
      needByExtKey.set(n.externalKey, n);
    } else {
      manualNeedByNaturalKey.set(
        naturalNeedKey(n.orgUnitId, n.roleType, n.positionId, n.teachingDisciplineId),
        n
      );
    }
  }

  for (const need of params.needs) {
    const unit =
      (need.unitExternalKey
        ? params.unitByExtKey.get(need.unitExternalKey.toLowerCase())
        : undefined) ?? params.unitByCode.get(need.unitCode);
    if (!unit) {
      needsSkipped += 1;
      continue;
    }
    const positionId = params.positionIdByTitle.get(need.positionTitle) ?? null;
    const roleType =
      (positionId ? params.positionRoleById.get(positionId) : undefined) ??
      inferHrmPositionSpec(need.positionTitle).roleType;
    const disciplineId = need.disciplineName
      ? (params.disciplineIdByCompact.get(
          compactHrmCatalogKey(need.disciplineName)
        ) ?? null)
      : null;
    const requiredHoursStr = need.requiredHours.toFixed(2);

    const natKey = naturalNeedKey(unit.id, roleType, positionId, disciplineId);
    const existing =
      needByExtKey.get(need.externalKey) ?? manualNeedByNaturalKey.get(natKey);
    if (!existing) {
      const [created] = await tx
        .insert(unitStaffingNeeds)
        .values({
          externalKey: need.externalKey,
          academicYearId: params.yearId,
          orgUnitId: unit.id,
          roleType,
          positionId,
          teachingDisciplineId: disciplineId,
          requiredHours: requiredHoursStr,
          notes: need.notes,
          sourceMeta: {
            sourceType: "automated_connector",
            manualOverrides: [],
            lastRunId: params.runId,
          },
          createdBy: params.actorId,
          updatedBy: params.actorId,
        })
        .returning();
      needByExtKey.set(need.externalKey, created);
      needsInserted += 1;
      continue;
    }

    const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
    const changes: Record<string, unknown> = {};
    const put = (field: string, nextVal: unknown, curVal: unknown) => {
      if (overrides.has(field)) return;
      if (nextVal === curVal) return;
      changes[field] = nextVal;
    };
    put("orgUnitId", unit.id, existing.orgUnitId);
    put("externalKey", need.externalKey, existing.externalKey);
    put("roleType", roleType, existing.roleType);
    put("positionId", positionId, existing.positionId);
    put("teachingDisciplineId", disciplineId, existing.teachingDisciplineId);
    put("requiredHours", requiredHoursStr, existing.requiredHours);
    if (need.notes !== null) put("notes", need.notes, existing.notes);

    if (Object.keys(changes).length === 0) {
      needsSkipped += 1;
      continue;
    }

    const [saved] = await tx
      .update(unitStaffingNeeds)
      .set({
        ...changes,
        sourceMeta: {
          ...(existing.sourceMeta ?? {
            sourceType: "automated_connector",
            manualOverrides: [],
          }),
          lastRunId: params.runId,
        },
        updatedAt: new Date(),
        updatedBy: params.actorId,
      })
      .where(eq(unitStaffingNeeds.id, existing.id))
      .returning();
    needByExtKey.set(need.externalKey, saved);
    manualNeedByNaturalKey.delete(natKey);
    needsUpdated += 1;
  }

  return { needsInserted, needsUpdated, needsSkipped };
}

export async function upsertSignifAssignments(
  tx: DbTransaction,
  params: {
    signifs: ParsedSignifInput[];
    yearId: string;
    runId: string;
    actorId: string;
    unitByExtKey: Map<string, OrgUnitRow>;
    unitByCode: Map<string, OrgUnitRow>;
    positionIdByTitle: Map<string, string>;
    positionRoleById: Map<string, (typeof positionCatalog.$inferSelect)["roleType"]>;
    disciplineIdByCompact: Map<string, string>;
  }
) {
  let assignmentsInserted = 0;
  let assignmentsUpdated = 0;
  let assignmentsSkipped = 0;
  let assignmentsUnmatched = 0;
  let assignmentsMissingPersonnelCode = 0;

  if (params.signifs.length === 0) {
    return {
      assignmentsInserted,
      assignmentsUpdated,
      assignmentsSkipped,
      assignmentsUnmatched,
      assignmentsMissingPersonnelCode,
    };
  }

  const allPersonnel = await tx
    .select({ id: personnel.id, personnelCode: personnel.personnelCode })
    .from(personnel)
    .where(isNull(personnel.deletedAt));
  const personnelIdByCode = new Map<string, string>();
  for (const p of allPersonnel) {
    const normalizedCode = p.personnelCode
      ? cleanCode(p.personnelCode, 32).replace(/\D/g, "")
      : "";
    if (normalizedCode) personnelIdByCode.set(normalizedCode, p.id);
  }

  const existingAssignments = await tx
    .select()
    .from(assignments)
    .where(
      and(
        eq(assignments.academicYearId, params.yearId),
        eq(assignments.status, "active"),
        isNull(assignments.deletedAt)
      )
    );
  const assignmentByExtKey = new Map<string, AssignmentRow>();
  for (const a of existingAssignments) {
    const key = (a.extraData as Record<string, unknown> | null)
      ?.hrmSignificationDetailKey;
    if (typeof key === "string" && key) {
      assignmentByExtKey.set(key, a);
    }
  }

  for (const s of params.signifs) {
    if (!s.personnelCode) {
      assignmentsMissingPersonnelCode += 1;
      continue;
    }
    const personnelId = personnelIdByCode.get(s.personnelCode);
    if (!personnelId) {
      assignmentsUnmatched += 1;
      continue;
    }
    const unit =
      (s.unitExternalKey
        ? params.unitByExtKey.get(s.unitExternalKey.toLowerCase())
        : undefined) ?? params.unitByCode.get(s.unitCode);
    if (!unit) {
      assignmentsSkipped += 1;
      continue;
    }

    const positionId = s.positionTitle
      ? (params.positionIdByTitle.get(s.positionTitle) ?? null)
      : null;
    const roleType =
      (positionId ? params.positionRoleById.get(positionId) : undefined) ??
      inferHrmPositionSpec(s.positionTitle).roleType;
    const disciplineId = s.disciplineName
      ? (params.disciplineIdByCompact.get(
          compactHrmCatalogKey(s.disciplineName)
        ) ?? null)
      : null;

    const obligatedHours =
      s.hourBucket === "obligated" ? s.hours.toFixed(2) : "0.00";
    const nonObligatedHours =
      s.hourBucket === "non_obligated" ? s.hours.toFixed(2) : "0.00";

    const existing = assignmentByExtKey.get(s.externalKey);
    if (!existing) {
      const [created] = await tx
        .insert(assignments)
        .values({
          academicYearId: params.yearId,
          personnelId,
          orgUnitId: unit.id,
          roleType,
          positionId,
          teachingDisciplineId: disciplineId,
          decreeNumber: s.decreeNumber,
          obligatedHours,
          nonObligatedHours,
          status: "active",
          startDate: s.startDate,
          endDate: s.endDate,
          extraData: s.extraData,
          sourceMeta: {
            sourceType: "automated_connector",
            manualOverrides: [],
            lastRunId: params.runId,
          },
          createdBy: params.actorId,
          updatedBy: params.actorId,
        })
        .returning();
      assignmentByExtKey.set(s.externalKey, created);
      assignmentsInserted += 1;
      continue;
    }

    const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
    const changes: Record<string, unknown> = {};
    const put = (field: string, nextVal: unknown, curVal: unknown) => {
      if (overrides.has(field)) return;
      if (nextVal instanceof Date && curVal instanceof Date) {
        if (nextVal.getTime() === curVal.getTime()) return;
      } else if (nextVal === curVal) {
        return;
      }
      changes[field] = nextVal;
    };
    put("personnelId", personnelId, existing.personnelId);
    put("orgUnitId", unit.id, existing.orgUnitId);
    put("roleType", roleType, existing.roleType);
    put("positionId", positionId, existing.positionId);
    put("teachingDisciplineId", disciplineId, existing.teachingDisciplineId);
    put("decreeNumber", s.decreeNumber, existing.decreeNumber);
    put("obligatedHours", obligatedHours, existing.obligatedHours);
    put("nonObligatedHours", nonObligatedHours, existing.nonObligatedHours);
    if (s.startDate) put("startDate", s.startDate, existing.startDate);
    if (s.endDate) put("endDate", s.endDate, existing.endDate);

    if (Object.keys(changes).length === 0) {
      assignmentsSkipped += 1;
      continue;
    }

    const [saved] = await tx
      .update(assignments)
      .set({
        ...changes,
        extraData: {
          ...(existing.extraData ?? {}),
          ...s.extraData,
        },
        sourceMeta: {
          ...(existing.sourceMeta ?? {
            sourceType: "automated_connector",
            manualOverrides: [],
          }),
          lastRunId: params.runId,
        },
        updatedAt: new Date(),
        updatedBy: params.actorId,
      })
      .where(eq(assignments.id, existing.id))
      .returning();
    assignmentByExtKey.set(s.externalKey, saved);
    assignmentsUpdated += 1;
  }

  return {
    assignmentsInserted,
    assignmentsUpdated,
    assignmentsSkipped,
    assignmentsUnmatched,
    assignmentsMissingPersonnelCode,
  };
}
