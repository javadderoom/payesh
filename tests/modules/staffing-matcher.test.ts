import { describe, expect, it } from "vitest";
import {
  evaluateDisciplineMatch,
  evaluateGenderMatch,
  evaluateTeachingTrackMatch,
  isPersonnelActivelyWorking,
  matchCandidatesForSlot,
  matchSlotsForCandidate,
  resolveCandidateTeachingTrack,
  resolveObligatedTarget,
  resolvePoolStatus,
  resolveSlotTeachingTrack,
  resolveTeachingTrackFromTitle,
  type OpenSlotItem,
  type StaffCandidateItem,
} from "@/modules/staffing/matcher";
import { slotCategoryKey, slotKey } from "@/modules/staffing/service-types";

function makeSlot(overrides: Partial<OpenSlotItem> = {}): OpenSlotItem {
  return {
    key: "u1::teacher::d-math",
    orgUnitId: "u1",
    unitCode: "1001",
    unitName: "دبیرستان پسرانه نمونه",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "متوسطه دوره اول",
    genderType: "پسرانه",
    isPoolUnit: null,
    poolSource: "none",
    roleType: "teacher",
    teachingDisciplineId: "d-math",
    disciplineKey: "d-math",
    disciplineName: "ریاضی",
    requiredHours: 24,
    activeAssignedHours: 6,
    draftAssignedHours: 0,
    officialShortageHours: 18,
    simulatedShortageHours: 18,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
    ...overrides,
  };
}

function makeCandidate(
  overrides: Partial<StaffCandidateItem> = {}
): StaffCandidateItem {
  return {
    id: "p1",
    nationalCode: "0012345679",
    personnelCode: "123456",
    fullName: "علی احمدی",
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
    assignedActiveObligated: 6,
    assignedActiveNonObligated: 0,
    assignedActiveNonPoolObligated: 6,
    poolActiveObligated: 0,
    assignedDraftObligated: 0,
    assignedDraftNonObligated: 0,
    availableHoursOfficial: 18,
    availableHoursSimulated: 18,
    officialGap: -18,
    isPoolMember: false,
    poolSource: "none",
    currentAssignments: [],
    matchedSlotsCount: 0,
    ...overrides,
  };
}

describe("staffing matcher", () => {
  it("resolves three-state manual pool flag with admin_unit auto fallback", () => {
    expect(
      resolvePoolStatus({
        unitType: "school",
        isPoolUnit: true,
        requiredHours: 100,
        activeAssignmentCount: 0,
      })
    ).toEqual({ isPoolMember: true, poolSource: "manual" });

    expect(
      resolvePoolStatus({
        unitType: "admin_unit",
        isPoolUnit: false,
        requiredHours: 0,
        activeAssignmentCount: 5,
      })
    ).toEqual({ isPoolMember: false, poolSource: "none" });

    expect(
      resolvePoolStatus({
        unitType: "admin_unit",
        isPoolUnit: null,
        requiredHours: 0,
        activeAssignmentCount: 3,
      })
    ).toEqual({ isPoolMember: true, poolSource: "auto" });

    expect(
      resolvePoolStatus({
        unitType: "admin_unit",
        isPoolUnit: null,
        requiredHours: 12,
        activeAssignmentCount: 3,
      })
    ).toEqual({ isPoolMember: false, poolSource: "none" });
  });

  it("resolves obligated target with priority yearly_profile > personnel_default > service_years_20 > base_24", () => {
    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: 18,
        defaultObligatedHours: 24,
        serviceYears: 25,
      })
    ).toEqual({
      obligatedTarget: 18,
      targetSource: "yearly_profile",
      isTargetEstimated: false,
    });

    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: null,
        defaultObligatedHours: 36,
        serviceYears: 25,
      })
    ).toEqual({
      obligatedTarget: 36,
      targetSource: "personnel_default",
      isTargetEstimated: false,
    });

    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: null,
        defaultObligatedHours: null,
        serviceYears: 20,
      })
    ).toEqual({
      obligatedTarget: 20,
      targetSource: "service_years_20",
      isTargetEstimated: true,
    });

    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: null,
        defaultObligatedHours: null,
        serviceYears: 19,
      })
    ).toEqual({
      obligatedTarget: 24,
      targetSource: "base_24",
      isTargetEstimated: true,
    });

    // Executive non-teaching roles (principal / vice_principal / admin_staff) keep base 24h.
    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: null,
        defaultObligatedHours: null,
        serviceYears: 25,
        isNonTeachingRole: true,
      })
    ).toEqual({
      obligatedTarget: 24,
      targetSource: "base_24",
      isTargetEstimated: true,
    });

    expect(
      resolveObligatedTarget({
        yearlyProfileTarget: null,
        defaultObligatedHours: null,
      })
    ).toEqual({
      obligatedTarget: 24,
      targetSource: "base_24",
      isTargetEstimated: true,
    });
  });

  it("evaluates discipline tiers and non-teaching roles accurately", () => {
    const mathSlot = makeSlot({ teachingDisciplineId: "d-math" });
    expect(
      evaluateDisciplineMatch(mathSlot, makeCandidate({ currentDisciplineId: "d-math" }))
    ).toBe("direct");
    expect(
      evaluateDisciplineMatch(mathSlot, makeCandidate({ qualifiedDisciplineIds: ["d-math"] }))
    ).toBe("qualified");
    expect(
      evaluateDisciplineMatch(mathSlot, makeCandidate({ historicalDisciplineIds: ["d-math"] }))
    ).toBe("historical");
    expect(
      evaluateDisciplineMatch(mathSlot, makeCandidate({ currentDisciplineId: "d-phys" }))
    ).toBe("unrelated");

    const counselorSlot = makeSlot({
      roleType: "counselor",
      teachingDisciplineId: null,
      disciplineName: null,
    });
    expect(
      evaluateDisciplineMatch(
        counselorSlot,
        makeCandidate({ primaryPositionRoleType: "counselor" })
      )
    ).toBe("direct");
    expect(
      evaluateDisciplineMatch(
        counselorSlot,
        makeCandidate({
          primaryPositionRoleType: "teacher",
          qualifiedRoles: ["counselor"],
        })
      )
    ).toBe("qualified");
    expect(
      evaluateDisciplineMatch(
        counselorSlot,
        makeCandidate({
          primaryPositionRoleType: "teacher",
          historicalRoleTypes: ["counselor"],
        })
      )
    ).toBe("historical");
  });

  it("evaluates gender compatibility gently without blocking mixed or unknown", () => {
    expect(evaluateGenderMatch("پسرانه", "مرد")).toBe("exact");
    expect(evaluateGenderMatch("دخترانه", "زن")).toBe("exact");
    expect(evaluateGenderMatch("مختلط", "مرد")).toBe("compatible");
    expect(evaluateGenderMatch(null, "زن")).toBe("compatible");
    expect(evaluateGenderMatch("دخترانه", "مرد")).toBe("mismatch");
    expect(evaluateGenderMatch("پسرانه", "زن")).toBe("mismatch");
  });

  it("ranks direct > qualified > historical > unrelated, then gender, active, pool, free hours", () => {
    const slot = makeSlot({ genderType: "پسرانه", teachingDisciplineId: "d-math" });

    const candidates = [
      makeCandidate({
        id: "unrelated-male",
        fullName: "نامرتبط",
        gender: "مرد",
        currentDisciplineId: "d-art",
        availableHoursOfficial: 24,
      }),
      makeCandidate({
        id: "hist-male",
        fullName: "سابقه‌دار",
        gender: "مرد",
        historicalDisciplineIds: ["d-math"],
      }),
      makeCandidate({
        id: "qual-male",
        fullName: "صلاحیت‌دار",
        gender: "مرد",
        qualifiedDisciplineIds: ["d-math"],
      }),
      makeCandidate({
        id: "direct-female",
        fullName: "مستقیم زن",
        gender: "زن",
        currentDisciplineId: "d-math",
        availableHoursOfficial: 24,
      }),
      makeCandidate({
        id: "direct-male-normal",
        fullName: "مستقیم عادی",
        gender: "مرد",
        currentDisciplineId: "d-math",
        availableHoursOfficial: 20,
        poolSource: "none",
        isPoolMember: false,
      }),
      makeCandidate({
        id: "direct-male-manual-pool",
        fullName: "مستقیم استخر دستی",
        gender: "مرد",
        currentDisciplineId: "d-math",
        availableHoursOfficial: 12,
        poolSource: "manual",
        isPoolMember: true,
      }),
      makeCandidate({
        id: "direct-male-auto-pool",
        fullName: "مستقیم استخر خودکار",
        gender: "مرد",
        currentDisciplineId: "d-math",
        availableHoursOfficial: 24,
        poolSource: "auto",
        isPoolMember: true,
      }),
    ];

    const withoutUnrelated = matchCandidatesForSlot(slot, candidates, {
      mode: "official",
    });
    expect(withoutUnrelated.map((r) => r.candidate.id)).toEqual([
      "direct-male-manual-pool",
      "direct-male-auto-pool",
      "direct-male-normal",
      "direct-female",
      "qual-male",
      "hist-male",
    ]);

    const withUnrelated = matchCandidatesForSlot(slot, candidates, {
      mode: "official",
      includeUnrelated: true,
    });
    expect(withUnrelated.at(-1)?.candidate.id).toBe("unrelated-male");
    expect(withUnrelated.at(-1)?.disciplineTier).toBe("unrelated");

    const exactGender = matchCandidatesForSlot(slot, candidates, {
      mode: "official",
      genderFilter: "exact",
    });
    expect(exactGender.some((r) => r.candidate.id === "direct-female")).toBe(false);
  });

  it("ignores distance, shift, and serviceYears and filters pool/load/inactive flags", () => {
    const slot = makeSlot();
    const candidates = [
      {
        ...makeCandidate({
          id: "c-free",
          currentDisciplineId: "d-math",
          availableHoursOfficial: 12,
          availableHoursSimulated: 0,
        }),
        // Extra irrelevant attributes must have zero effect on ranking.
        shiftType: "عصر",
        locationType: "روستایی",
        serviceYears: 2,
      } as StaffCandidateItem,
      {
        ...makeCandidate({
          id: "c-leave",
          currentDisciplineId: "d-math",
          employmentStatus: "شاغل",
          currentStatus: "مرخصی بدون حقوق",
          isActivelyWorking: isPersonnelActivelyWorking("شاغل", "مرخصی بدون حقوق"),
        }),
      } as StaffCandidateItem,
    ];

    expect(
      matchCandidatesForSlot(slot, candidates, { mode: "official" }).map(
        (r) => r.candidate.id
      )
    ).toEqual(["c-free"]);
    expect(
      matchCandidatesForSlot(slot, candidates, { mode: "simulated" })
    ).toEqual([]);
    expect(
      matchCandidatesForSlot(slot, candidates, {
        mode: "simulated",
        includeFullLoad: true,
        includeInactive: true,
      }).map((r) => r.candidate.id)
    ).toEqual(["c-free", "c-leave"]);
  });

  it("matches open slots for a candidate with admin-unit and services toggles", () => {
    const candidate = makeCandidate({ currentDisciplineId: "d-math" });
    const slots = [
      makeSlot({ key: "s-school", unitName: "دبیرستان الف", unitType: "school" }),
      makeSlot({
        key: "s-admin",
        unitName: "اداره آموزش",
        unitType: "admin_unit",
      }),
      makeSlot({
        key: "s-service",
        unitName: "دبیرستان ب",
        teachingDisciplineId: "d-svc",
        disciplineName: "خدمات",
      }),
    ];

    expect(
      matchSlotsForCandidate(candidate, slots, {
        mode: "official",
        includeUnrelated: true,
        hideServices: true,
      }).map((r) => r.slot.key)
    ).toEqual(["s-school"]);

    expect(
      matchSlotsForCandidate(candidate, slots, {
        mode: "official",
        includeUnrelated: true,
        includeAdminUnits: true,
        hideServices: false,
      }).map((r) => r.slot.key)
    ).toEqual(["s-admin", "s-school", "s-service"]);
  });

  it("separates honaramooz and ostadkar tracks in slot keys and candidate matching", () => {
    expect(resolveTeachingTrackFromTitle("هنرآموز(دانشجو)")).toBe("honaramooz");
    expect(resolveTeachingTrackFromTitle("استادکار")).toBe("ostadkar");
    expect(resolveTeachingTrackFromTitle("دبیر")).toBeNull();
    expect(resolveSlotTeachingTrack("teacher", ["استادکار"])).toBe("ostadkar");
    expect(resolveSlotTeachingTrack("teacher", ["هنرآموز"])).toBe("honaramooz");
    expect(resolveSlotTeachingTrack("teacher", ["دبیر"])).toBe("general");
    expect(resolveSlotTeachingTrack("principal", ["هنرآموز"])).toBe("general");

    expect(
      resolveCandidateTeachingTrack({
        primaryPostTitle: "دبیر",
        teachingJobFamily: "هنرآموزی",
      })
    ).toBe("honaramooz");
    expect(
      resolveCandidateTeachingTrack({
        primaryPostTitle: "هنرآموز",
        teachingJobFamily: "دبیری",
      })
    ).toBe("honaramooz");
    expect(
      resolveCandidateTeachingTrack({
        primaryPostTitle: "دبیر",
        teachingJobFamily: "دبیری",
      })
    ).toBe("general");
    expect(
      resolveCandidateTeachingTrack({
        primaryPostTitle: null,
        teachingJobFamily: "-",
      })
    ).toBeNull();

    expect(slotKey("u1", "teacher", "d-net", "honaramooz")).toBe(
      "u1::teacher::d-net::honaramooz"
    );
    expect(slotKey("u1", "teacher", "d-net", "ostadkar")).toBe(
      "u1::teacher::d-net::ostadkar"
    );
    expect(slotKey("u1", "teacher", "d-net", "general")).toBe("u1::teacher::d-net");
    expect(
      slotCategoryKey({
        roleType: "teacher",
        disciplineKey: "d-net",
        teachingTrack: "ostadkar",
      })
    ).toBe("teacher::d-net::ostadkar");

    expect(evaluateTeachingTrackMatch("ostadkar", "honaramooz")).toBe("mismatch");
    expect(evaluateTeachingTrackMatch("ostadkar", "ostadkar")).toBe("exact");
    expect(evaluateTeachingTrackMatch("ostadkar", null)).toBe("compatible");

    const ostadkarSlot = makeSlot({
      teachingDisciplineId: "d-net",
      teachingTrack: "ostadkar",
    });
    const honaramoozCand = makeCandidate({
      id: "c-honar",
      currentDisciplineId: "d-net",
      teachingTrack: "honaramooz",
    });
    const ostadkarCand = makeCandidate({
      id: "c-ostad",
      currentDisciplineId: "d-net",
      teachingTrack: "ostadkar",
    });

    expect(evaluateDisciplineMatch(ostadkarSlot, honaramoozCand)).toBe("unrelated");
    expect(evaluateDisciplineMatch(ostadkarSlot, ostadkarCand)).toBe("direct");

    expect(
      matchCandidatesForSlot(ostadkarSlot, [honaramoozCand, ostadkarCand], {
        mode: "official",
      }).map((r) => [r.candidate.id, r.teachingTrackMatch])
    ).toEqual([["c-ostad", "exact"]]);

    expect(
      matchCandidatesForSlot(ostadkarSlot, [honaramoozCand, ostadkarCand], {
        mode: "official",
        includeUnrelated: true,
      }).map((r) => [r.candidate.id, r.disciplineTier, r.teachingTrackMatch])
    ).toEqual([
      ["c-ostad", "direct", "exact"],
      ["c-honar", "unrelated", "mismatch"],
    ]);
  });
});
