import {
  EXECUTIVE_NON_TEACHING_ROLE_TYPES,
  type AssignmentStatus,
  type RoleType,
} from "@/core/domain-constants";
import type { SurplusSlotItem } from "./analytics";
import {
  evaluateDisciplineMatch,
  highestPoolSource,
  isPersonnelActivelyWorking,
  resolveCandidateTeachingTrack,
  resolveObligatedTarget,
  resolvePoolStatus,
  resolveSlotTeachingTrack,
  roundHours,
  type CandidateAssignmentItem,
  type OpenSlotItem,
  type PoolSource,
  type StaffCandidateItem,
  type TeachingTrack,
} from "./matcher";
import {
  slotKey,
  ZERO_UUID,
  type DraftAssignmentRow,
  type StaffingWorkbenchSummary,
} from "./service-types";
import type { WorkbenchRawData } from "./workbench-loaders";

export function aggregateWorkbenchData(raw: WorkbenchRawData): {
  openSlots: OpenSlotItem[];
  surplusSlots: SurplusSlotItem[];
  candidates: StaffCandidateItem[];
  draftAssignments: DraftAssignmentRow[];
  summary: StaffingWorkbenchSummary;
} {
  const {
    needRows,
    currentYearAssignments,
    historicalAssignments,
    personnelRows,
    qualifiedDiscRows,
    yearlyProfileRows,
    allUnitsRows,
    allPositionsRows,
    allDisciplinesRows,
  } = raw;

  const unitById = new Map(allUnitsRows.map((u) => [u.id, u]));
  const positionById = new Map(allPositionsRows.map((p) => [p.id, p]));
  const disciplineNameById = new Map(allDisciplinesRows.map((d) => [d.id, d.name]));
  const personnelById = new Map(personnelRows.map((p) => [p.id, p]));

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

  const needBySlot = new Map<
    string,
    {
      orgUnitId: string;
      roleType: RoleType;
      teachingTrack: TeachingTrack;
      teachingDisciplineId: string | null;
      disciplineKey: string;
      requiredHours: number;
      positionIds: Set<string>;
    }
  >();
  for (const row of needRows) {
    const discKey = row.disciplineKey ?? row.teachingDisciplineId ?? ZERO_UUID;
    const posTitle = row.positionId ? positionById.get(row.positionId)?.title : undefined;
    const track = resolveSlotTeachingTrack(row.roleType, posTitle ? [posTitle] : []);
    const key = slotKey(row.orgUnitId, row.roleType, discKey, track);
    const existing = needBySlot.get(key);
    if (existing) {
      existing.requiredHours = roundHours(
        existing.requiredHours + Number(row.requiredHours)
      );
      if (row.positionId) existing.positionIds.add(row.positionId);
    } else {
      const positionIds = new Set<string>();
      if (row.positionId) positionIds.add(row.positionId);
      needBySlot.set(key, {
        orgUnitId: row.orgUnitId,
        roleType: row.roleType,
        teachingTrack: track,
        teachingDisciplineId: row.teachingDisciplineId,
        disciplineKey: discKey,
        requiredHours: roundHours(Number(row.requiredHours)),
        positionIds,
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
      teachingTrack: TeachingTrack;
      teachingDisciplineId: string | null;
      disciplineKey: string;
      positionIds: Set<string>;
    }
  >();
  const candidateAssignsMap = new Map<string, CandidateAssignmentItem[]>();
  const draftTransferOutBySourceId = new Map<string, number>();
  const draftAssignments: DraftAssignmentRow[] = [];

  for (const [k, need] of needBySlot) {
    slotMetaMap.set(k, {
      orgUnitId: need.orgUnitId,
      roleType: need.roleType,
      teachingTrack: need.teachingTrack,
      teachingDisciplineId: need.teachingDisciplineId,
      disciplineKey: need.disciplineKey,
      positionIds: new Set(need.positionIds),
    });
  }

  const activeAssignById = new Map<
    string,
    { slotKey: string; obligatedHours: number }
  >();
  for (const asg of currentYearAssignments) {
    if (asg.status === "active") {
      const discKey = asg.disciplineKey ?? asg.teachingDisciplineId ?? ZERO_UUID;
      const posTitle = asg.positionId ? positionById.get(asg.positionId)?.title : undefined;
      const track = resolveSlotTeachingTrack(asg.roleType, posTitle ? [posTitle] : []);
      activeAssignById.set(asg.id, {
        slotKey: slotKey(asg.orgUnitId, asg.roleType, discKey, track),
        obligatedHours: roundHours(Number(asg.obligatedHours)),
      });
    }
  }

  for (const asg of currentYearAssignments) {
    const discKey = asg.disciplineKey ?? asg.teachingDisciplineId ?? ZERO_UUID;
    const posTitle = asg.positionId ? positionById.get(asg.positionId)?.title : undefined;
    const track = resolveSlotTeachingTrack(asg.roleType, posTitle ? [posTitle] : []);
    const key = slotKey(asg.orgUnitId, asg.roleType, discKey, track);
    const ob = Number(asg.obligatedHours);
    const nob = Number(asg.nonObligatedHours);
    const total = roundHours(ob + nob);

    const existingSlotMeta = slotMetaMap.get(key);
    if (!existingSlotMeta) {
      const positionIds = new Set<string>();
      if (asg.positionId) positionIds.add(asg.positionId);
      slotMetaMap.set(key, {
        orgUnitId: asg.orgUnitId,
        roleType: asg.roleType,
        teachingTrack: track,
        teachingDisciplineId: asg.teachingDisciplineId,
        disciplineKey: discKey,
        positionIds,
      });
    } else if (asg.positionId) {
      existingSlotMeta.positionIds.add(asg.positionId);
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
        if (activeAssignById.has(srcId)) {
          draftTransferOutBySourceId.set(
            srcId,
            roundHours((draftTransferOutBySourceId.get(srcId) ?? 0) + ob)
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

  for (const [srcId, rawTransferOut] of draftTransferOutBySourceId) {
    const src = activeAssignById.get(srcId);
    if (!src) continue;
    const clamped = Math.min(src.obligatedHours, rawTransferOut);
    draftTransferOutBySourceId.set(srcId, roundHours(clamped));
    draftTransferOutBySlot.set(
      src.slotKey,
      roundHours((draftTransferOutBySlot.get(src.slotKey) ?? 0) + clamped)
    );
  }

  const openSlots: OpenSlotItem[] = [];
  for (const [key, need] of needBySlot) {
    const activeHours = activeHoursBySlot.get(key) ?? 0;
    const draftHours = draftHoursBySlot.get(key) ?? 0;
    const transferOutDraft = draftTransferOutBySlot.get(key) ?? 0;
    const officialShortage = Math.max(0, roundHours(need.requiredHours - activeHours));
    const simulatedShortage = Math.max(
      0,
      roundHours(need.requiredHours - activeHours - draftHours + transferOutDraft)
    );
    if (officialShortage <= 0 && simulatedShortage <= 0) continue;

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
      governanceType: unit.governanceType,
      annexStatus: unit.annexStatus,
      studentCount: unit.studentCount,
      isPoolUnit: unit.isPoolUnit,
      poolSource: poolInfo.poolSource,
      roleType: need.roleType,
      teachingTrack: need.teachingTrack,
      positionIds: Array.from(need.positionIds),
      positionTitles: Array.from(need.positionIds)
        .map((id) => positionById.get(id)?.title)
        .filter((t): t is string => Boolean(t)),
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
    if (officialSurplus <= 0 && simulatedSurplus <= 0) continue;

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
      governanceType: unit.governanceType,
      annexStatus: unit.annexStatus,
      studentCount: unit.studentCount,
      isPoolUnit: unit.isPoolUnit,
      poolSource: poolInfo.poolSource,
      roleType: meta.roleType,
      teachingTrack: meta.teachingTrack,
      positionIds: Array.from(meta.positionIds),
      positionTitles: Array.from(meta.positionIds)
        .map((id) => positionById.get(id)?.title)
        .filter((t): t is string => Boolean(t)),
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
    const teachingTrack = resolveCandidateTeachingTrack({
      primaryPostTitle: person.primaryPostTitle,
      teachingJobFamily: person.teachingJobFamily,
      assignmentPositionTitles: assigns
        .filter((asg) => asg.status === "active")
        .map((asg) => asg.positionTitle),
    });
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
      primaryPostTitle: person.primaryPostTitle,
      teachingJobFamily: person.teachingJobFamily,
      teachingTrack,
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

  const activeAvailableCandidates = candidates.filter(
    (c) => c.isActivelyWorking && c.availableHoursOfficial > 0
  );
  // Pre-index candidate disciplines & roles into Sets so matching avoids repeated linear .includes().
  const byDisc = new Map<string, Set<string>>();
  const byRole = new Map<RoleType, Set<string>>();
  const candDirectDisc = new Map<string, Set<string>>();
  const candQualDisc = new Map<string, Set<string>>();
  const candidateById = new Map(activeAvailableCandidates.map((c) => [c.id, c]));

  const addToBucket = <K>(map: Map<K, Set<string>>, key: K, id: string) => {
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(id);
  };

  for (const c of activeAvailableCandidates) {
    const directSet = new Set<string>();
    if (c.currentDisciplineId) {
      directSet.add(c.currentDisciplineId);
      addToBucket(byDisc, c.currentDisciplineId, c.id);
    }
    if (c.primaryDisciplineId) {
      directSet.add(c.primaryDisciplineId);
      addToBucket(byDisc, c.primaryDisciplineId, c.id);
    }
    candDirectDisc.set(c.id, directSet);

    const qualSet = new Set<string>();
    for (const d of c.qualifiedDisciplineIds) {
      qualSet.add(d);
      addToBucket(byDisc, d, c.id);
    }
    candQualDisc.set(c.id, qualSet);

    for (const d of c.historicalDisciplineIds) {
      addToBucket(byDisc, d, c.id);
    }
    if (c.primaryPositionRoleType) addToBucket(byRole, c.primaryPositionRoleType, c.id);
    for (const r of c.qualifiedRoles) addToBucket(byRole, r, c.id);
    for (const r of c.historicalRoleTypes) addToBucket(byRole, r, c.id);
  }

  const candidateSlotCounts = new Map<string, number>();

  for (const slot of openSlots) {
    const relevantIds = slot.teachingDisciplineId
      ? byDisc.get(slot.teachingDisciplineId)
      : byRole.get(slot.roleType);
    if (!relevantIds || relevantIds.size === 0) {
      slot.matchedCandidatesCount = 0;
      slot.directOrQualifiedCount = 0;
      continue;
    }
    let matched = 0;
    let directOrQualified = 0;
    for (const cid of relevantIds) {
      const candidate = candidateById.get(cid);
      if (!candidate) continue;
      const tier = evaluateDisciplineMatch(slot, candidate);
      if (tier !== "unrelated") {
        matched += 1;
        if (
          slot.teachingDisciplineId
            ? candDirectDisc.get(cid)?.has(slot.teachingDisciplineId) ||
              candQualDisc.get(cid)?.has(slot.teachingDisciplineId)
            : tier === "direct" || tier === "qualified"
        ) {
          directOrQualified += 1;
        }
        if (slot.unitType === "school" && slot.officialShortageHours > 0) {
          candidateSlotCounts.set(cid, (candidateSlotCounts.get(cid) ?? 0) + 1);
        }
      }
    }
    slot.matchedCandidatesCount = matched;
    slot.directOrQualifiedCount = directOrQualified;
  }

  for (const candidate of candidates) {
    candidate.matchedSlotsCount = candidateSlotCounts.get(candidate.id) ?? 0;
  }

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
