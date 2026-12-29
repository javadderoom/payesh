import { describe, expect, it } from "vitest";
import {
  buildStaffingAnalytics,
  classifyShortageTheme,
  type SurplusSlotItem,
} from "@/modules/staffing/analytics";
import type { OpenSlotItem, StaffCandidateItem } from "@/modules/staffing/matcher";

function makeOpenSlot(overrides: Partial<OpenSlotItem> = {}): OpenSlotItem {
  return {
    key: "s1::teacher::d-math",
    orgUnitId: "s1",
    unitCode: "1001",
    unitName: "دبیرستان الف",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "متوسطه دوره اول",
    genderType: "پسرانه",
    isPoolUnit: false,
    poolSource: "none",
    roleType: "teacher",
    teachingDisciplineId: "d-math",
    disciplineKey: "d-math",
    disciplineName: "ریاضی",
    requiredHours: 24,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 24,
    simulatedShortageHours: 24,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
    ...overrides,
  };
}

function makeSurplus(overrides: Partial<SurplusSlotItem> = {}): SurplusSlotItem {
  return {
    key: "p1::teacher::d-pool",
    orgUnitId: "p1",
    unitCode: "P1",
    unitName: "دانشجویان متعهدخدمت",
    unitType: "admin_unit",
    unitSubtype: "متعهدین خدمت",
    educationLevel: null,
    genderType: "مختلط",
    isPoolUnit: null,
    poolSource: "auto",
    roleType: "teacher",
    teachingDisciplineId: "d-pool",
    disciplineKey: "d-pool",
    disciplineName: "متعهدین خدمت",
    requiredHours: 0,
    activeObligatedHours: 48,
    activeNonObligatedHours: 0,
    activeAssignedHours: 48,
    draftAssignedHours: 0,
    officialSurplusHours: 48,
    simulatedSurplusHours: 48,
    ...overrides,
  };
}

function makeCandidate(
  overrides: Partial<StaffCandidateItem> = {}
): StaffCandidateItem {
  return {
    id: "c1",
    nationalCode: "0012345679",
    personnelCode: "10",
    fullName: "کاربر آزمایشی",
    gender: "مرد",
    employmentStatus: "شاغل",
    currentStatus: null,
    isActivelyWorking: true,
    primaryPositionRoleType: "teacher",
    primaryDisciplineId: null,
    primaryDisciplineName: null,
    currentDisciplineId: null,
    currentDisciplineName: null,
    qualifiedDisciplineIds: [],
    qualifiedDisciplineNames: [],
    qualifiedRoles: [],
    historicalDisciplineIds: [],
    historicalDisciplineNames: [],
    historicalRoleTypes: [],
    obligatedTarget: 24,
    targetSource: "base_24",
    isTargetEstimated: true,
    assignedActiveObligated: 20,
    assignedActiveNonObligated: 4,
    assignedActiveNonPoolObligated: 20,
    poolActiveObligated: 0,
    assignedDraftObligated: 0,
    assignedDraftNonObligated: 0,
    availableHoursOfficial: 4,
    availableHoursSimulated: 4,
    officialGap: -4,
    isPoolMember: false,
    poolSource: "none",
    currentAssignments: [
      {
        id: "a1",
        orgUnitId: "s1",
        unitCode: "1001",
        unitName: "دبیرستان الف",
        unitType: "school",
        isPoolUnit: false,
        poolSource: "none",
        roleType: "teacher",
        positionId: null,
        positionTitle: null,
        teachingDisciplineId: "d-math",
        disciplineName: "ریاضی",
        decreeNumber: null,
        obligatedHours: 20,
        nonObligatedHours: 4,
        status: "active",
      },
    ],
    matchedSlotsCount: 0,
    ...overrides,
  };
}

describe("staffing analytics categorization", () => {
  it("reconciles shortages, surpluses, overlaps, themes, load buckets, and status flags", () => {
    const openSlots: OpenSlotItem[] = [
      makeOpenSlot({
        key: "s1::other::svc",
        roleType: "other",
        teachingDisciplineId: "d-svc",
        disciplineKey: "d-svc",
        disciplineName: "خدمات",
        officialShortageHours: 72,
        simulatedShortageHours: 72,
      }),
      makeOpenSlot({
        key: "s1::vice_principal::none",
        roleType: "vice_principal",
        teachingDisciplineId: null,
        disciplineKey: "none",
        disciplineName: null,
        officialShortageHours: 40,
        simulatedShortageHours: 20,
        activeAssignedHours: 10,
      }),
      makeOpenSlot({
        key: "a1::other::svc",
        orgUnitId: "a1",
        unitName: "مرکز سنجش",
        unitType: "admin_unit",
        roleType: "other",
        teachingDisciplineId: "d-svc",
        disciplineKey: "d-svc",
        disciplineName: "خدمات",
        officialShortageHours: 36,
        simulatedShortageHours: 36,
      }),
    ];

    const surplusSlots: SurplusSlotItem[] = [
      makeSurplus(),
      makeSurplus({
        key: "s2::vice_principal::none",
        orgUnitId: "s2",
        unitName: "هنرستان ب",
        unitType: "school",
        unitSubtype: "مدرسه",
        educationLevel: "متوسطه دوره دوم کاردانش",
        poolSource: "none",
        roleType: "vice_principal",
        teachingDisciplineId: null,
        disciplineKey: "none",
        disciplineName: null,
        requiredHours: 40,
        activeObligatedHours: 64,
        activeAssignedHours: 64,
        officialSurplusHours: 24,
        simulatedSurplusHours: 24,
      }),
    ];

    const candidates: StaffCandidateItem[] = [
      makeCandidate({ id: "c-under" }),
      makeCandidate({
        id: "c-retired",
        employmentStatus: "بازنشسته",
        isActivelyWorking: false,
        currentAssignments: [
          {
            id: "a2",
            orgUnitId: "p1",
            unitCode: "P1",
            unitName: "دانشجویان متعهدخدمت",
            unitType: "admin_unit",
            isPoolUnit: null,
            poolSource: "auto",
            roleType: "teacher",
            positionId: null,
            positionTitle: null,
            teachingDisciplineId: "d-pool",
            disciplineName: "متعهدین خدمت",
            decreeNumber: null,
            obligatedHours: 40,
            nonObligatedHours: 0,
            status: "active",
          },
        ],
      }),
    ];

    const official = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates,
      mode: "official",
    });

    expect(official.totals.schoolShortageHours).toBe(112);
    expect(official.totals.adminShortageHours).toBe(36);
    expect(official.totals.totalShortageHours).toBe(148);
    expect(official.totals.schoolSurplusHours).toBe(24);
    expect(official.totals.adminSurplusHours).toBe(48);
    expect(official.totals.totalSurplusHours).toBe(72);
    expect(official.totals.totalMatchableHours).toBe(24);
    expect(official.overlaps[0]?.label).toBe("معاون");
    expect(official.shortage.byTheme[0]?.key).toBe("services");
    expect(official.shortage.byDepth.find((b) => b.key === "empty")?.hours).toBe(72);
    expect(official.shortage.byDepth.find((b) => b.key === "partial")?.hours).toBe(40);
    expect(official.surplus.adminByUnit[0]?.hasNoNeed).toBe(true);
    expect(official.surplus.schoolByOrigin[0]?.key).toBe("over_assigned");
    expect(
      official.workforce.loadBuckets.find((b) => b.key === "under_24")?.people
    ).toBe(1);
    expect(
      official.workforce.loadBuckets.find((b) => b.key === "over_36")?.people
    ).toBe(1);
    expect(official.workforce.statusFlags[0]?.key).toBe("retired");
    expect(official.workforce.statusFlags[0]?.hours).toBe(40);

    const simulated = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates,
      mode: "simulated",
    });
    expect(simulated.totals.schoolShortageHours).toBe(92);
    expect(simulated.totals.totalMatchableHours).toBe(20);

    // Excluding `services` removes custodial shortage from totals and recalculates buckets cleanly.
    const withoutServices = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates,
      mode: "official",
      excludedThemes: ["services"],
    });
    expect(withoutServices.totals.schoolShortageHours).toBe(40);
    expect(withoutServices.totals.adminShortageHours).toBe(0);
    expect(withoutServices.shortage.byTheme.some((b) => b.key === "services")).toBe(false);
    expect(withoutServices.totals.totalShortageHours).toBe(40);

    // Granular discipline key exclusion hides only one exact (roleType, disciplineKey) pair.
    const firstTopKey = official.shortage.topDisciplines[0]!.key;
    const firstTopHours = official.shortage.topDisciplines[0]!.hours;
    const withoutOneDiscipline = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates,
      mode: "official",
      excludedDisciplineKeys: [firstTopKey],
    });
    expect(withoutOneDiscipline.totals.schoolShortageHours).toBe(
      official.totals.schoolShortageHours - firstTopHours
    );
    expect(
      withoutOneDiscipline.shortage.topDisciplines.some((d) => d.key === firstTopKey)
    ).toBe(false);

    // Plumbing/building health (`تاسیسات بهداشتی ساختمان`) must classify as vocational, not health.
    expect(
      classifyShortageTheme({
        roleType: "teacher",
        disciplineName: "تاسیسات بهداشتی ساختمان",
      }).key
    ).toBe("vocational");
    expect(
      classifyShortageTheme({
        roleType: "other",
        disciplineName: "مربی بهداشت",
      }).key
    ).toBe("health");
  });
});
