import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { SessionUser } from "@/core/auth/types";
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
import {
  EXECUTIVE_NON_TEACHING_ROLE_TYPES,
  type AssignmentStatus,
  type RoleType,
} from "@/core/domain-constants";
import { requirePermission } from "@/core/rbac/permissions";
import type { SurplusSlotItem } from "./analytics";
import {
  evaluateDisciplineMatch,
  highestPoolSource,
  isPersonnelActivelyWorking,
  resolveObligatedTarget,
  resolvePoolStatus,
  roundHours,
  type CandidateAssignmentItem,
  type OpenSlotItem,
  type PoolSource,
  type StaffCandidateItem,
} from "./matcher";

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

export interface DraftAssignmentRow {
  id: string;
  academicYearId: string;
  personnelId: string;
  fullName: string;
  nationalCode: string;
  gender: string | null;
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  unitGenderType: string | null;
  roleType: RoleType;
  positionId: string | null;
  positionTitle: string | null;
  teachingDisciplineId: string | null;
  disciplineName: string | null;
  decreeNumber: string | null;
  obligatedHours: number;
  nonObligatedHours: number;
  totalHours: number;
  notes: string | null;
  updatedAt: string;
}

export interface StaffingWorkbenchSummary {
  schoolOpenSlotCount: number;
  schoolOfficialShortageHours: number;
  schoolSimulatedShortageHours: number;
  schoolDraftCoveredCount: number;
  adminOpenSlotCount: number;
  adminOfficialShortageHours: number;
  availableStaffCount: number;
  availableOfficialHours: number;
  availableSimulatedHours: number;
  poolStaffCount: number;
  poolHoursTotal: number;
  manualPoolStaffCount: number;
  manualPoolHours: number;
  autoPoolStaffCount: number;
  autoPoolHours: number;
  unmatchedSchoolSlotCount: number;
  draftCount: number;
  draftHoursTotal: number;
}

export interface StaffingWorkbenchData {
  academicYear: { id: string; code: string; title: string; isCurrent: boolean } | null;
  openSlots: OpenSlotItem[];
  surplusSlots: SurplusSlotItem[];
  candidates: StaffCandidateItem[];
  draftAssignments: DraftAssignmentRow[];
  summary: StaffingWorkbenchSummary;
}

function slotKey(
  orgUnitId: string,
  roleType: RoleType,
  disciplineKey: string
): string {
  return `${orgUnitId}::${roleType}::${disciplineKey}`;
}

/**
 * Load all data required for the bidirectional `/staffing` workbench in parallel.
 * Reconciles official school shortage hours directly against `unit_staffing_needs`
 * minus active `assignments`, matching dashboard and `school_staffing_balance` semantics.
 */
export async function getStaffingWorkbenchData(
  actor: SessionUser | null | undefined,
  options: { academicYearId?: string } = {}
): Promise<StaffingWorkbenchData> {
  requirePermission(actor, "org_units:view");
  requirePermission(actor, "personnel:view");

  const yearRows = options.academicYearId
    ? await db
        .select({
          id: academicYears.id,
          code: academicYears.code,
          title: academicYears.title,
          isCurrent: academicYears.isCurrent,
        })
        .from(academicYears)
        .where(eq(academicYears.id, options.academicYearId))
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

  const selectedYear = yearRows[0] ?? null;
  if (!selectedYear) {
    return {
      academicYear: null,
      openSlots: [],
      surplusSlots: [],
      candidates: [],
      draftAssignments: [],
      summary: {
        schoolOpenSlotCount: 0,
        schoolOfficialShortageHours: 0,
        schoolSimulatedShortageHours: 0,
        schoolDraftCoveredCount: 0,
        adminOpenSlotCount: 0,
        adminOfficialShortageHours: 0,
        availableStaffCount: 0,
        availableOfficialHours: 0,
        availableSimulatedHours: 0,
        poolStaffCount: 0,
        poolHoursTotal: 0,
        manualPoolStaffCount: 0,
        manualPoolHours: 0,
        autoPoolStaffCount: 0,
        autoPoolHours: 0,
        unmatchedSchoolSlotCount: 0,
        draftCount: 0,
        draftHoursTotal: 0,
      },
    };
  }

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
          eq(unitStaffingNeeds.academicYearId, selectedYear.id),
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
          eq(assignments.academicYearId, selectedYear.id),
          inArray(assignments.status, ["active", "draft"]),
          isNull(assignments.deletedAt)
        )
      ),
    db
      .select({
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
          eq(personnelYearlyProfiles.academicYearId, selectedYear.id),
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

  const unitById = new Map(allUnitsRows.map((u) => [u.id, u]));
  const positionById = new Map(allPositionsRows.map((p) => [p.id, p]));
  const disciplineNameById = new Map(allDisciplinesRows.map((d) => [d.id, d.name]));
  const personnelById = new Map(personnelRows.map((p) => [p.id, p]));

  // Aggregate total required hours and active assignment counts per org unit for auto pool detection.
  const unitRequiredHours = new Map<string, number>();
  for (const need of needRows) {
    unitRequiredHours.set(
      need.orgUnitId,
      roundHours((unitRequiredHours.get(need.orgUnitId) ?? 0) + Number(need.requiredHours))
    );
  }
  const unitActiveAssignCount = new Map<string, number>();
  for (const asg of currentYearAssignments) {
    if (asg.status === "active") {
      unitActiveAssignCount.set(
        asg.orgUnitId,
        (unitActiveAssignCount.get(asg.orgUnitId) ?? 0) + 1
      );
    }
  }

  const unitPoolMap = new Map<string, { isPoolMember: boolean; poolSource: PoolSource }>();
  for (const unit of allUnitsRows) {
    unitPoolMap.set(
      unit.id,
      resolvePoolStatus({
        unitType: unit.unitType,
        isPoolUnit: unit.isPoolUnit,
        requiredHours: unitRequiredHours.get(unit.id) ?? 0,
        activeAssignmentCount: unitActiveAssignCount.get(unit.id) ?? 0,
      })
    );
  }

  // Group needs and active/draft hours by (org_unit_id, role_type, discipline_key).
  const needBySlot = new Map<
    string,
    {
      orgUnitId: string;
      roleType: RoleType;
      teachingDisciplineId: string | null;
      disciplineKey: string;
      requiredHours: number;
    }
  >();
  for (const row of needRows) {
    const discKey = row.disciplineKey ?? row.teachingDisciplineId ?? ZERO_UUID;
    const key = slotKey(row.orgUnitId, row.roleType, discKey);
    const existing = needBySlot.get(key);
    if (existing) {
      existing.requiredHours = roundHours(
        existing.requiredHours + Number(row.requiredHours)
      );
    } else {
      needBySlot.set(key, {
        orgUnitId: row.orgUnitId,
        roleType: row.roleType,
        teachingDisciplineId: row.teachingDisciplineId,
        disciplineKey: discKey,
        requiredHours: roundHours(Number(row.requiredHours)),
      });
    }
  }

  const activeHoursBySlot = new Map<string, number>();
  const activeObBySlot = new Map<string, number>();
  const activeNobBySlot = new Map<string, number>();
  const draftHoursBySlot = new Map<string, number>();
  const draftTransferOutBySlot = new Map<string, number>();
  const slotMetaMap = new Map<
    string,
    {
      orgUnitId: string;
      roleType: RoleType;
      teachingDisciplineId: string | null;
      disciplineKey: string;
    }
  >();
  const candidateAssignsMap = new Map<string, CandidateAssignmentItem[]>();
  const draftTransferOutBySourceId = new Map<string, number>();
  const draftAssignments: DraftAssignmentRow[] = [];

  for (const [k, need] of needBySlot) {
    slotMetaMap.set(k, {
      orgUnitId: need.orgUnitId,
      roleType: need.roleType,
      teachingDisciplineId: need.teachingDisciplineId,
      disciplineKey: need.disciplineKey,
    });
  }

  const assignmentKeyById = new Map<string, string>();
  for (const asg of currentYearAssignments) {
    const discKey = asg.disciplineKey ?? asg.teachingDisciplineId ?? ZERO_UUID;
    assignmentKeyById.set(asg.id, slotKey(asg.orgUnitId, asg.roleType, discKey));
  }

  for (const asg of currentYearAssignments) {
    const discKey = asg.disciplineKey ?? asg.teachingDisciplineId ?? ZERO_UUID;
    const key = slotKey(asg.orgUnitId, asg.roleType, discKey);
    const ob = Number(asg.obligatedHours);
    const nob = Number(asg.nonObligatedHours);
    const total = roundHours(ob + nob);

    if (!slotMetaMap.has(key)) {
      slotMetaMap.set(key, {
        orgUnitId: asg.orgUnitId,
        roleType: asg.roleType,
        teachingDisciplineId: asg.teachingDisciplineId,
        disciplineKey: discKey,
      });
    }

    if (asg.status === "active") {
      activeHoursBySlot.set(key, roundHours((activeHoursBySlot.get(key) ?? 0) + total));
      activeObBySlot.set(key, roundHours((activeObBySlot.get(key) ?? 0) + ob));
      activeNobBySlot.set(key, roundHours((activeNobBySlot.get(key) ?? 0) + nob));
    } else if (asg.status === "draft") {
      draftHoursBySlot.set(key, roundHours((draftHoursBySlot.get(key) ?? 0) + total));
      const extra = asg.extraData as Record<string, unknown> | null;
      if (typeof extra?.transferFromAssignmentId === "string" && ob > 0) {
        const srcId = extra.transferFromAssignmentId;
        draftTransferOutBySourceId.set(
          srcId,
          roundHours((draftTransferOutBySourceId.get(srcId) ?? 0) + ob)
        );
        const srcSlotKey = assignmentKeyById.get(srcId);
        if (srcSlotKey) {
          draftTransferOutBySlot.set(
            srcSlotKey,
            roundHours((draftTransferOutBySlot.get(srcSlotKey) ?? 0) + ob)
          );
        }
      }
    }

    const unit = unitById.get(asg.orgUnitId);
    const pos = asg.positionId ? positionById.get(asg.positionId) : undefined;
    const poolInfo = unitPoolMap.get(asg.orgUnitId) ?? {
      isPoolMember: false,
      poolSource: "none" as PoolSource,
    };

    if (unit) {
      const assignItem: CandidateAssignmentItem = {
        id: asg.id,
        orgUnitId: unit.id,
        unitCode: unit.unitCode,
        unitName: unit.name,
        unitType: unit.unitType,
        isPoolUnit: unit.isPoolUnit,
        poolSource: poolInfo.poolSource,
        roleType: asg.roleType,
        positionId: asg.positionId,
        positionTitle: pos?.title ?? null,
        teachingDisciplineId: asg.teachingDisciplineId,
        disciplineName: asg.teachingDisciplineId
          ? (disciplineNameById.get(asg.teachingDisciplineId) ?? null)
          : null,
        decreeNumber: asg.decreeNumber,
        obligatedHours: roundHours(ob),
        nonObligatedHours: roundHours(nob),
        status: asg.status as AssignmentStatus,
      };
      const list = candidateAssignsMap.get(asg.personnelId);
      if (list) list.push(assignItem);
      else candidateAssignsMap.set(asg.personnelId, [assignItem]);

      if (asg.status === "draft") {
        const person = personnelById.get(asg.personnelId);
        if (person) {
          draftAssignments.push({
            id: asg.id,
            academicYearId: asg.academicYearId,
            personnelId: person.id,
            fullName: [person.firstName, person.lastName].filter(Boolean).join(" "),
            nationalCode: person.nationalCode,
            gender: person.gender,
            orgUnitId: unit.id,
            unitCode: unit.unitCode,
            unitName: unit.name,
            unitType: unit.unitType,
            unitGenderType: unit.genderType,
            roleType: asg.roleType,
            positionId: asg.positionId,
            positionTitle: pos?.title ?? null,
            teachingDisciplineId: asg.teachingDisciplineId,
            disciplineName: asg.teachingDisciplineId
              ? (disciplineNameById.get(asg.teachingDisciplineId) ?? null)
              : null,
            decreeNumber: asg.decreeNumber,
            obligatedHours: roundHours(ob),
            nonObligatedHours: roundHours(nob),
            totalHours: total,
            notes: asg.notes,
            updatedAt: asg.updatedAt.toISOString(),
          });
        }
      }
    }
  }

  draftAssignments.sort((a, b) => {
    const unitCmp = a.unitName.localeCompare(b.unitName, "fa");
    if (unitCmp !== 0) return unitCmp;
    return a.fullName.localeCompare(b.fullName, "fa");
  });

  // Build historical taught disciplines & roles per personnel across all non-draft assignments.
  const histDiscByPerson = new Map<string, Set<string>>();
  const histRolesByPerson = new Map<string, Set<RoleType>>();
  for (const row of historicalAssignments) {
    if (row.teachingDisciplineId) {
      let set = histDiscByPerson.get(row.personnelId);
      if (!set) {
        set = new Set();
        histDiscByPerson.set(row.personnelId, set);
      }
      set.add(row.teachingDisciplineId);
    }
    let rSet = histRolesByPerson.get(row.personnelId);
    if (!rSet) {
      rSet = new Set();
      histRolesByPerson.set(row.personnelId, rSet);
    }
    rSet.add(row.roleType);
  }

  const qualDiscByPerson = new Map<string, Set<string>>();
  for (const row of qualifiedDiscRows) {
    let set = qualDiscByPerson.get(row.personnelId);
    if (!set) {
      set = new Set();
      qualDiscByPerson.set(row.personnelId, set);
    }
    set.add(row.teachingDisciplineId);
  }

  const yearlyTargetByPerson = new Map<string, number>();
  for (const row of yearlyProfileRows) {
    yearlyTargetByPerson.set(row.personnelId, Number(row.obligatedHoursTarget));
  }

  const openSlots: OpenSlotItem[] = [];
  for (const [key, need] of needBySlot) {
    const activeHours = activeHoursBySlot.get(key) ?? 0;
    const draftHours = draftHoursBySlot.get(key) ?? 0;
    const officialShortage = Math.max(0, roundHours(need.requiredHours - activeHours));
    const simulatedShortage = Math.max(
      0,
      roundHours(need.requiredHours - activeHours - draftHours)
    );
    if (officialShortage <= 0 && simulatedShortage <= 0) {
      continue;
    }

    const unit = unitById.get(need.orgUnitId);
    if (!unit) continue;
    const poolInfo = unitPoolMap.get(unit.id) ?? {
      isPoolMember: false,
      poolSource: "none" as PoolSource,
    };

    openSlots.push({
      key,
      orgUnitId: unit.id,
      unitCode: unit.unitCode,
      unitName: unit.name,
      unitType: unit.unitType,
      unitSubtype: unit.unitSubtype,
      educationLevel: unit.educationLevel,
      genderType: unit.genderType,
      isPoolUnit: unit.isPoolUnit,
      poolSource: poolInfo.poolSource,
      roleType: need.roleType,
      teachingDisciplineId: need.teachingDisciplineId,
      disciplineKey: need.disciplineKey,
      disciplineName: need.teachingDisciplineId
        ? (disciplineNameById.get(need.teachingDisciplineId) ?? null)
        : null,
      requiredHours: need.requiredHours,
      activeAssignedHours: activeHours,
      draftAssignedHours: draftHours,
      officialShortageHours: officialShortage,
      simulatedShortageHours: simulatedShortage,
      matchedCandidatesCount: 0,
      directOrQualifiedCount: 0,
    });
  }

  openSlots.sort((a, b) => {
    if (a.officialShortageHours !== b.officialShortageHours) {
      return b.officialShortageHours - a.officialShortageHours;
    }
    return a.unitName.localeCompare(b.unitName, "fa");
  });

  // Collect surplus slots across both over-assigned need rows and no-need assignments.
  const surplusSlots: SurplusSlotItem[] = [];
  for (const [key, meta] of slotMetaMap) {
    const requiredHours = needBySlot.get(key)?.requiredHours ?? 0;
    const activeHours = activeHoursBySlot.get(key) ?? 0;
    const draftHours = draftHoursBySlot.get(key) ?? 0;
    const transferOutDraft = draftTransferOutBySlot.get(key) ?? 0;
    const officialSurplus = Math.max(0, roundHours(activeHours - requiredHours));
    const simulatedSurplus = Math.max(
      0,
      roundHours(activeHours + draftHours - transferOutDraft - requiredHours)
    );
    if (officialSurplus <= 0 && simulatedSurplus <= 0) {
      continue;
    }

    const unit = unitById.get(meta.orgUnitId);
    if (!unit) continue;
    const poolInfo = unitPoolMap.get(unit.id) ?? {
      isPoolMember: false,
      poolSource: "none" as PoolSource,
    };

    surplusSlots.push({
      key,
      orgUnitId: unit.id,
      unitCode: unit.unitCode,
      unitName: unit.name,
      unitType: unit.unitType,
      unitSubtype: unit.unitSubtype,
      educationLevel: unit.educationLevel,
      genderType: unit.genderType,
      isPoolUnit: unit.isPoolUnit,
      poolSource: poolInfo.poolSource,
      roleType: meta.roleType,
      teachingDisciplineId: meta.teachingDisciplineId,
      disciplineKey: meta.disciplineKey,
      disciplineName: meta.teachingDisciplineId
        ? (disciplineNameById.get(meta.teachingDisciplineId) ?? null)
        : null,
      requiredHours,
      activeObligatedHours: activeObBySlot.get(key) ?? 0,
      activeNonObligatedHours: activeNobBySlot.get(key) ?? 0,
      activeAssignedHours: activeHours,
      draftAssignedHours: draftHours,
      officialSurplusHours: officialSurplus,
      simulatedSurplusHours: simulatedSurplus,
    });
  }
  surplusSlots.sort((a, b) => {
    if (a.officialSurplusHours !== b.officialSurplusHours) {
      return b.officialSurplusHours - a.officialSurplusHours;
    }
    return a.unitName.localeCompare(b.unitName, "fa");
  });

  const candidates: StaffCandidateItem[] = personnelRows.map((person) => {
    const assigns = candidateAssignsMap.get(person.id) ?? [];
    let assignedActiveObligated = 0;
    let assignedActiveNonObligated = 0;
    let assignedActiveNonPoolObligated = 0;
    let poolActiveObligated = 0;
    let nonPoolDeferredTransferOut = 0;
    let assignedDraftObligated = 0;
    let assignedDraftNonObligated = 0;
    const activePoolSources: PoolSource[] = [];

    for (const asg of assigns) {
      if (asg.status === "active") {
        assignedActiveObligated = roundHours(assignedActiveObligated + asg.obligatedHours);
        assignedActiveNonObligated = roundHours(
          assignedActiveNonObligated + asg.nonObligatedHours
        );
        if (asg.poolSource !== "none") {
          poolActiveObligated = roundHours(poolActiveObligated + asg.obligatedHours);
          activePoolSources.push(asg.poolSource);
        } else {
          assignedActiveNonPoolObligated = roundHours(
            assignedActiveNonPoolObligated + asg.obligatedHours
          );
          nonPoolDeferredTransferOut = roundHours(
            nonPoolDeferredTransferOut +
              Math.min(asg.obligatedHours, draftTransferOutBySourceId.get(asg.id) ?? 0)
          );
        }
      } else if (asg.status === "draft") {
        assignedDraftObligated = roundHours(assignedDraftObligated + asg.obligatedHours);
        assignedDraftNonObligated = roundHours(
          assignedDraftNonObligated + asg.nonObligatedHours
        );
      }
    }

    const poolSource = highestPoolSource(activePoolSources);
    const primaryPosRole = person.primaryPositionId
      ? (positionById.get(person.primaryPositionId)?.roleType ?? null)
      : null;
    const isNonTeachingRole =
      (primaryPosRole !== null &&
        EXECUTIVE_NON_TEACHING_ROLE_TYPES.includes(primaryPosRole)) ||
      assigns.some(
        (asg) =>
          asg.status === "active" &&
          EXECUTIVE_NON_TEACHING_ROLE_TYPES.includes(asg.roleType)
      );
    const targetInfo = resolveObligatedTarget({
      yearlyProfileTarget: yearlyTargetByPerson.has(person.id)
        ? yearlyTargetByPerson.get(person.id)!
        : null,
      defaultObligatedHours:
        person.defaultObligatedHours !== null
          ? Number(person.defaultObligatedHours)
          : null,
      serviceYears: person.serviceYears,
      isNonTeachingRole,
    });

    const qualifiedDisciplineIds = Array.from(qualDiscByPerson.get(person.id) ?? []);
    const historicalDisciplineIds = Array.from(histDiscByPerson.get(person.id) ?? []);
    const historicalRoleTypes = Array.from(histRolesByPerson.get(person.id) ?? []);

    const availableHoursOfficial = Math.max(
      0,
      roundHours(targetInfo.obligatedTarget - assignedActiveNonPoolObligated)
    );
    const availableHoursSimulated = Math.max(
      0,
      roundHours(
        targetInfo.obligatedTarget -
          Math.max(0, assignedActiveNonPoolObligated - nonPoolDeferredTransferOut) -
          assignedDraftObligated
      )
    );

    return {
      id: person.id,
      nationalCode: person.nationalCode,
      personnelCode: person.personnelCode,
      fullName: [person.firstName, person.lastName].filter(Boolean).join(" "),
      gender: person.gender,
      employmentStatus: person.employmentStatus,
      currentStatus: person.currentStatus,
      isActivelyWorking: isPersonnelActivelyWorking(
        person.employmentStatus,
        person.currentStatus
      ),
      primaryPositionRoleType: primaryPosRole,
      primaryDisciplineId: person.primaryDisciplineId,
      primaryDisciplineName: person.primaryDisciplineId
        ? (disciplineNameById.get(person.primaryDisciplineId) ?? null)
        : null,
      currentDisciplineId: person.currentDisciplineId,
      currentDisciplineName: person.currentDisciplineId
        ? (disciplineNameById.get(person.currentDisciplineId) ?? null)
        : null,
      qualifiedDisciplineIds,
      qualifiedDisciplineNames: qualifiedDisciplineIds
        .map((id) => disciplineNameById.get(id))
        .filter((name): name is string => Boolean(name)),
      qualifiedRoles: (person.qualifiedRoles ?? []) as RoleType[],
      historicalDisciplineIds,
      historicalDisciplineNames: historicalDisciplineIds
        .map((id) => disciplineNameById.get(id))
        .filter((name): name is string => Boolean(name)),
      historicalRoleTypes,
      obligatedTarget: targetInfo.obligatedTarget,
      targetSource: targetInfo.targetSource,
      isTargetEstimated: targetInfo.isTargetEstimated,
      assignedActiveObligated,
      assignedActiveNonObligated,
      assignedActiveNonPoolObligated,
      poolActiveObligated,
      assignedDraftObligated,
      assignedDraftNonObligated,
      availableHoursOfficial,
      availableHoursSimulated,
      officialGap: roundHours(assignedActiveObligated - targetInfo.obligatedTarget),
      isPoolMember: poolSource !== "none",
      poolSource,
      currentAssignments: assigns,
      matchedSlotsCount: 0,
    };
  });

  // Compute fast match counts for official active working candidates with free hours.
  const activeAvailableCandidates = candidates.filter(
    (c) => c.isActivelyWorking && c.availableHoursOfficial > 0
  );
  const candidateSlotCounts = new Map<string, number>();

  for (const slot of openSlots) {
    let matched = 0;
    let directOrQualified = 0;
    for (const candidate of activeAvailableCandidates) {
      const tier = evaluateDisciplineMatch(slot, candidate);
      if (tier !== "unrelated") {
        matched += 1;
        if (tier === "direct" || tier === "qualified") {
          directOrQualified += 1;
        }
        if (slot.unitType === "school" && slot.officialShortageHours > 0) {
          candidateSlotCounts.set(
            candidate.id,
            (candidateSlotCounts.get(candidate.id) ?? 0) + 1
          );
        }
      }
    }
    slot.matchedCandidatesCount = matched;
    slot.directOrQualifiedCount = directOrQualified;
  }

  for (const candidate of candidates) {
    candidate.matchedSlotsCount = candidateSlotCounts.get(candidate.id) ?? 0;
  }

  // Compute KPI summary with strict separation of schools vs admin units and official vs draft.
  let schoolOpenSlotCount = 0;
  let schoolOfficialShortageHours = 0;
  let schoolSimulatedShortageHours = 0;
  let schoolDraftCoveredCount = 0;
  let adminOpenSlotCount = 0;
  let adminOfficialShortageHours = 0;
  let unmatchedSchoolSlotCount = 0;

  for (const slot of openSlots) {
    if (slot.unitType === "school") {
      if (slot.officialShortageHours > 0) {
        schoolOpenSlotCount += 1;
        schoolOfficialShortageHours = roundHours(
          schoolOfficialShortageHours + slot.officialShortageHours
        );
        if (slot.matchedCandidatesCount === 0) {
          unmatchedSchoolSlotCount += 1;
        }
        if (slot.simulatedShortageHours === 0) {
          schoolDraftCoveredCount += 1;
        }
      }
      schoolSimulatedShortageHours = roundHours(
        schoolSimulatedShortageHours + slot.simulatedShortageHours
      );
    } else if (slot.officialShortageHours > 0) {
      adminOpenSlotCount += 1;
      adminOfficialShortageHours = roundHours(
        adminOfficialShortageHours + slot.officialShortageHours
      );
    }
  }

  let availableStaffCount = 0;
  let availableOfficialHours = 0;
  let availableSimulatedHours = 0;
  let poolStaffCount = 0;
  let poolHoursTotal = 0;
  let manualPoolStaffCount = 0;
  let manualPoolHours = 0;
  let autoPoolStaffCount = 0;
  let autoPoolHours = 0;

  for (const c of candidates) {
    if (c.isActivelyWorking && c.availableHoursOfficial > 0) {
      availableStaffCount += 1;
      availableOfficialHours = roundHours(
        availableOfficialHours + c.availableHoursOfficial
      );
    }
    if (c.isActivelyWorking && c.availableHoursSimulated > 0) {
      availableSimulatedHours = roundHours(
        availableSimulatedHours + c.availableHoursSimulated
      );
    }
    if (c.isPoolMember) {
      poolStaffCount += 1;
      poolHoursTotal = roundHours(poolHoursTotal + c.poolActiveObligated);
      if (c.poolSource === "manual") {
        manualPoolStaffCount += 1;
        manualPoolHours = roundHours(manualPoolHours + c.poolActiveObligated);
      } else if (c.poolSource === "auto") {
        autoPoolStaffCount += 1;
        autoPoolHours = roundHours(autoPoolHours + c.poolActiveObligated);
      }
    }
  }

  const draftHoursTotal = roundHours(
    draftAssignments.reduce((sum, row) => sum + row.totalHours, 0)
  );

  return {
    academicYear: selectedYear,
    openSlots,
    surplusSlots,
    candidates,
    draftAssignments,
    summary: {
      schoolOpenSlotCount,
      schoolOfficialShortageHours,
      schoolSimulatedShortageHours,
      schoolDraftCoveredCount,
      adminOpenSlotCount,
      adminOfficialShortageHours,
      availableStaffCount,
      availableOfficialHours,
      availableSimulatedHours,
      poolStaffCount,
      poolHoursTotal,
      manualPoolStaffCount,
      manualPoolHours,
      autoPoolStaffCount,
      autoPoolHours,
      unmatchedSchoolSlotCount,
      draftCount: draftAssignments.length,
      draftHoursTotal,
    },
  };
}
