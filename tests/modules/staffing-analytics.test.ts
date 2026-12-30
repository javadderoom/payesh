import { describe, expect, it } from "vitest";
import {
  buildStaffingAnalytics,
  classifyShortageTheme,
  formatSlotPositionLabel,
  resolveEquivalentDisciplineGroup,
  type SurplusSlotItem,
} from "@/modules/staffing/analytics";
import {
  getQuotaPressureRows,
  matchSlotToHrIndex,
} from "@/modules/staffing/hr-index-mapping";
import {
  computeEffectiveQuota,
  type HrIndexRow,
} from "@/modules/hr-indexes/shared";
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

    // Real catalog position title classifies vocational even when discipline name isn't in regex.
    expect(
      classifyShortageTheme({
        roleType: "teacher",
        positionTitles: ["هنرآموز"],
        disciplineName: "شایستگی های غیر فنی",
      }).key
    ).toBe("vocational");
    expect(
      formatSlotPositionLabel({
        roleType: "teacher",
        positionTitles: ["هنرآموز", "استادکار"],
      })
    ).toBe("هنرآموز / استادکار");
    expect(
      formatSlotPositionLabel({
        roleType: "teacher",
        positionTitles: [],
      })
    ).toBe("دبیر / آموزگار");
  });

  it("applies optional noise filters, zero-quota detection, and same-unit TeachingGroup reconciliation", () => {
    const now = new Date();
    const hrRows: HrIndexRow[] = [
      {
        id: "h1",
        academicYearId: "y1",
        rowNumber: 1,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "مراقب سلامت مدارس (عادی/استثنائی) (نفر)",
        unit: "person",
        allocatedValue: 4,
        usedValue: 4,
        remainingValue: 0,
        changeRequestValue: 0,
        utilizationPercent: 100,
        status: "full",
        linkedPositionIds: ["pos-health"],
        linkedRoleTypes: [],
        effectiveRatio: 80,
        quotaScope: "all",
        notes: null,
        updatedAt: now,
      },
      {
        id: "h2",
        academicYearId: "y1",
        rowNumber: 2,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "مشاور مدارس (نفر)",
        unit: "person",
        allocatedValue: 8,
        usedValue: 7,
        remainingValue: 1,
        changeRequestValue: 0,
        utilizationPercent: 87.5,
        status: "available",
        linkedPositionIds: [],
        linkedRoleTypes: ["counselor"],
        effectiveRatio: 80,
        quotaScope: "all",
        notes: null,
        updatedAt: now,
      },
      {
        id: "h3",
        academicYearId: "y1",
        rowNumber: 3,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "مدیر غیردولتی (نفر)",
        unit: "person",
        allocatedValue: 1,
        usedValue: 1,
        remainingValue: 0,
        changeRequestValue: 0,
        utilizationPercent: 100,
        status: "full",
        linkedPositionIds: [],
        linkedRoleTypes: ["principal"],
        effectiveRatio: 80,
        quotaScope: "non_public",
        notes: null,
        updatedAt: now,
      },
      {
        id: "h4",
        academicYearId: "y1",
        rowNumber: 4,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "غیرموظف گروه معلم (ساعت)",
        unit: "hour",
        allocatedValue: 394,
        usedValue: 381,
        remainingValue: 13,
        changeRequestValue: 0,
        utilizationPercent: 96.7,
        status: "available",
        linkedPositionIds: [],
        linkedRoleTypes: ["teacher"],
        effectiveRatio: 80,
        quotaScope: "non_obligated",
        notes: null,
        updatedAt: now,
      },
    ];

    // Floor rounding for person-unit quotas at 80%: 8*0.8=6.4 -> 6 (remaining = -1).
    expect(computeEffectiveQuota(hrRows[1]!)).toMatchObject({
      ratio: 80,
      effectiveAllocated: 6,
      effectiveRemaining: -1,
      effectiveStatus: "exceeded",
    });
    // At 100% override, counselor still has +1 remaining.
    expect(computeEffectiveQuota(hrRows[1]!, 100)).toMatchObject({
      ratio: 100,
      effectiveAllocated: 8,
      effectiveRemaining: 1,
      effectiveStatus: "available",
    });
    // Hour-unit quotas keep decimals at 80%: 394*0.8=315.2.
    expect(computeEffectiveQuota(hrRows[3]!).effectiveAllocated).toBe(315.2);

    // Scope guards: non_obligated never blocks teacher slots; non_public only matches غیردولتی.
    expect(
      matchSlotToHrIndex(
        { roleType: "teacher", governanceType: "دولتی" },
        hrRows
      )
    ).toBeNull();
    expect(
      matchSlotToHrIndex(
        { roleType: "principal", governanceType: "دولتی" },
        hrRows
      )
    ).toBeNull();
    expect(
      matchSlotToHrIndex(
        { roleType: "principal", governanceType: "غیردولتی" },
        hrRows
      )?.isExhausted
    ).toBe(true);
    expect(
      matchSlotToHrIndex(
        { roleType: "other", positionIds: ["pos-health"], governanceType: "دولتی" },
        hrRows
      )?.isExhausted
    ).toBe(true);

    const pressure80 = getQuotaPressureRows(
      hrRows,
      [
        {
          ...makeOpenSlot({
            key: "c1",
            roleType: "counselor",
            governanceType: "دولتی",
            officialShortageHours: 24,
          }),
        },
      ],
      (s) => s.officialShortageHours
    );
    expect(pressure80.find((p) => p.id === "h2")?.blockedShortageHours).toBe(24);

    const openSlots: OpenSlotItem[] = [
      makeOpenSlot({
        key: "pub-pe",
        orgUnitId: "s-pub",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "تربیت بدنی",
        officialShortageHours: 18,
        simulatedShortageHours: 18,
      }),
      makeOpenSlot({
        key: "pub-bio",
        orgUnitId: "s-pub",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "زیست شناسی",
        officialShortageHours: 11,
        simulatedShortageHours: 11,
      }),
      makeOpenSlot({
        key: "pub-acc",
        orgUnitId: "s-pub",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "حسابداری",
        officialShortageHours: 16,
        simulatedShortageHours: 16,
      }),
      makeOpenSlot({
        key: "priv-dir",
        orgUnitId: "s-priv",
        governanceType: "غیردولتی",
        studentCount: 90,
        roleType: "principal",
        disciplineName: null,
        officialShortageHours: 36,
        simulatedShortageHours: 36,
      }),
      makeOpenSlot({
        key: "zero-stu",
        orgUnitId: "s-zero",
        governanceType: "دولتی",
        studentCount: 0,
        roleType: "counselor",
        disciplineName: "مشاوره",
        officialShortageHours: 24,
        simulatedShortageHours: 24,
      }),
      makeOpenSlot({
        key: "health-slot",
        orgUnitId: "s-health",
        governanceType: "دولتی",
        studentCount: 40,
        roleType: "other",
        positionIds: ["pos-health"],
        disciplineName: "مراقب سلامت مدارس",
        officialShortageHours: 12,
        simulatedShortageHours: 12,
      }),
    ];

    const surplusSlots: SurplusSlotItem[] = [
      makeSurplus({
        key: "surp-pe",
        orgUnitId: "s-pub",
        unitType: "school",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "تربیت بدنی (متوسطه اول )",
        officialSurplusHours: 18,
        simulatedSurplusHours: 18,
      }),
      makeSurplus({
        key: "surp-health-subj",
        orgUnitId: "s-pub",
        unitType: "school",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "سلامت و بهداشت",
        officialSurplusHours: 11,
        simulatedSurplusHours: 11,
      }),
      makeSurplus({
        key: "surp-acc",
        orgUnitId: "s-pub",
        unitType: "school",
        governanceType: "دولتی",
        studentCount: 180,
        disciplineName: "حسابداری مالی",
        officialSurplusHours: 16,
        simulatedSurplusHours: 16,
      }),
    ];

    expect(
      resolveEquivalentDisciplineGroup({
        roleType: "other",
        disciplineName: "سلامت و بهداشت",
      })
    ).toBeNull();
    expect(
      resolveEquivalentDisciplineGroup({
        roleType: "teacher",
        disciplineName: "ریاضیات (متوسطه اول)",
      })
    ).toBe("grp::math");

    const raw = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates: [],
      mode: "official",
    });
    expect(raw.totals.schoolShortageHours).toBe(117);
    expect(raw.hiddenSummary.reconciledHours).toBe(0);

    const cleaned = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates: [],
      mode: "official",
      noiseOptions: {
        excludeNonPublic: true,
        excludeZeroStudentUnits: true,
        excludeZeroQuotaRoles: true,
        hrIndexRows: hrRows,
        reconcileSameGroup: true,
      },
    });
    expect(cleaned.totals.schoolShortageHours).toBe(0);
    expect(cleaned.hiddenSummary.shortageHours).toBe(72); // 36 + 24 + 12
    expect(cleaned.hiddenSummary.shortageRows).toBe(3);
    expect(cleaned.hiddenSummary.quotaBlockedShortageHours).toBe(12); // health-slot (non-public & zero-stu already filtered)
    expect(cleaned.hiddenSummary.reconciledHours).toBe(45); // 18 + 11 + 16

    const min50 = buildStaffingAnalytics({
      openSlots,
      surplusSlots,
      candidates: [],
      mode: "official",
      noiseOptions: { minStudents: 50 },
    });
    // Excludes zero-stu (24) and health-slot with 40 students (12) = 36h hidden
    expect(min50.hiddenSummary.shortageHours).toBe(36);
    expect(min50.totals.schoolShortageHours).toBe(81);
  });

  it("keeps honaramooz surplus and ostadkar shortage separated in overlaps and reconciliation", () => {
    const ostadkarShort = makeOpenSlot({
      key: "u1::teacher::d-net::ostadkar",
      orgUnitId: "u1",
      unitName: "هنرستان الف",
      unitType: "school",
      roleType: "teacher",
      teachingTrack: "ostadkar",
      positionTitles: ["استادکار"],
      teachingDisciplineId: "d-net",
      disciplineKey: "d-net",
      disciplineName: "شبکه و نرم افزار رایانه",
      requiredHours: 24,
      activeAssignedHours: 8,
      officialShortageHours: 16,
      simulatedShortageHours: 16,
    });
    const honaramoozSurp = makeSurplus({
      key: "u1::teacher::d-net::honaramooz",
      orgUnitId: "u1",
      unitName: "هنرستان الف",
      unitType: "school",
      roleType: "teacher",
      teachingTrack: "honaramooz",
      positionTitles: ["هنرآموز"],
      teachingDisciplineId: "d-net",
      disciplineKey: "d-net",
      disciplineName: "شبکه و نرم افزار رایانه",
      requiredHours: 59,
      activeAssignedHours: 107,
      officialSurplusHours: 48,
      simulatedSurplusHours: 48,
    });

    const result = buildStaffingAnalytics({
      openSlots: [ostadkarShort],
      surplusSlots: [honaramoozSurp],
      candidates: [],
      mode: "official",
      noiseOptions: { reconcileSameGroup: true },
    });

    expect(result.totals.schoolShortageHours).toBe(16);
    expect(result.totals.schoolSurplusHours).toBe(48);
    expect(result.overlaps).toHaveLength(0);
    expect(result.hiddenSummary.reconciledHours).toBe(0);
    expect(result.shortage.topDisciplines[0]?.sublabel).toBe("استادکار");
    expect(result.surplus.schoolTopDisciplines[0]?.sublabel).toBe("هنرآموز");
  });
});
