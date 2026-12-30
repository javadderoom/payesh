// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirectMock,
  pushMock,
  getCurrentUserMock,
  getWorkbenchMock,
  listYearsMock,
  listDisciplinesMock,
  listCatalogsMock,
  quickAssignMock,
  addQualMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  pushMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  getWorkbenchMock: vi.fn(),
  listYearsMock: vi.fn(),
  listDisciplinesMock: vi.fn(),
  listCatalogsMock: vi.fn(),
  quickAssignMock: vi.fn(),
  addQualMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/staffing/service", () => ({
  getStaffingWorkbenchData: getWorkbenchMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listYearsMock,
  listTeachingDisciplines: listDisciplinesMock,
  listCatalogOptionsByCategories: listCatalogsMock,
}));

vi.mock("@/modules/personnel/assignment-service", () => ({
  createAssignment: quickAssignMock,
  promoteDraftAssignments: vi.fn(),
  softDeleteAssignment: vi.fn(),
  transferOrMoveAssignment: vi.fn(),
}));

vi.mock("@/modules/personnel/personnel-service", () => ({
  addQualifiedDiscipline: addQualMock,
}));

vi.mock("@/modules/personnel/yearly-profile-service", () => ({
  upsertPersonnelYearlyProfile: vi.fn(),
}));

vi.mock("@/app/(portal)/request-ip", () => ({
  requestIp: async () => "127.0.0.1",
}));

import StaffingPage from "@/app/(portal)/staffing/page";
import { StaffingAnalysisView } from "@/app/(portal)/reports/analysis/staffing-analysis-view";
import { quickAssignAction } from "@/app/(portal)/staffing/actions";
import { StaffingWorkbench } from "@/app/(portal)/staffing/staffing-workbench";
import {
  buildRoleFilterItems,
  matchesSlotRoleFilter,
} from "@/app/(portal)/staffing/components/workbench-shared";
import type { StaffingWorkbenchData } from "@/modules/staffing/service";

const editorUser = {
  id: "u1",
  username: "edu",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس آموزش",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: [
    "org_units:view",
    "personnel:view",
    "personnel:edit",
    "reports:export",
  ],
};

const sampleData: StaffingWorkbenchData = {
  academicYear: {
    id: "y1",
    code: "1405-1406",
    title: "۱۴۰۵–۱۴۰۶",
    isCurrent: true,
  },
  openSlots: [
    {
      key: "s1::teacher::d-math",
      orgUnitId: "s1",
      unitCode: "1001",
      unitName: "دبیرستان پسرانه بهار",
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
      activeAssignedHours: 6,
      draftAssignedHours: 6,
      officialShortageHours: 18,
      simulatedShortageHours: 12,
      matchedCandidatesCount: 0,
      directOrQualifiedCount: 0,
    },
  ],
  surplusSlots: [
    {
      key: "pool-1::teacher::d-art",
      orgUnitId: "pool-1",
      unitCode: "P1",
      unitName: "استخر متعهدین",
      unitType: "admin_unit",
      unitSubtype: "متعهدین خدمت",
      educationLevel: null,
      genderType: "مختلط",
      isPoolUnit: true,
      poolSource: "manual",
      roleType: "teacher",
      teachingDisciplineId: "d-art",
      disciplineKey: "d-art",
      disciplineName: "هنر",
      requiredHours: 0,
      activeObligatedHours: 24,
      activeNonObligatedHours: 0,
      activeAssignedHours: 24,
      draftAssignedHours: 0,
      officialSurplusHours: 24,
      simulatedSurplusHours: 24,
    },
  ],
  candidates: [
    {
      id: "p1",
      nationalCode: "0012345679",
      personnelCode: "111",
      fullName: "فاطمه حسینی",
      gender: "زن",
      employmentStatus: "شاغل",
      currentStatus: null,
      isActivelyWorking: true,
      primaryPositionRoleType: "teacher",
      primaryDisciplineId: "d-art",
      primaryDisciplineName: "هنر",
      currentDisciplineId: "d-art",
      currentDisciplineName: "هنر",
      qualifiedDisciplineIds: [],
      qualifiedDisciplineNames: [],
      qualifiedRoles: [],
      historicalDisciplineIds: [],
      historicalDisciplineNames: [],
      historicalRoleTypes: [],
      obligatedTarget: 20,
      targetSource: "service_years_20",
      isTargetEstimated: true,
      assignedActiveObligated: 24,
      assignedActiveNonObligated: 0,
      assignedActiveNonPoolObligated: 0,
      poolActiveObligated: 24,
      assignedDraftObligated: 0,
      assignedDraftNonObligated: 0,
      availableHoursOfficial: 24,
      availableHoursSimulated: 24,
      officialGap: 0,
      isPoolMember: true,
      poolSource: "manual",
      currentAssignments: [
        {
          id: "a-pool",
          orgUnitId: "pool-1",
          unitCode: "P1",
          unitName: "استخر متعهدین",
          unitType: "admin_unit",
          isPoolUnit: true,
          poolSource: "manual",
          roleType: "teacher",
          positionId: null,
          positionTitle: "دبیر",
          teachingDisciplineId: "d-art",
          disciplineName: "هنر",
          decreeNumber: null,
          obligatedHours: 24,
          nonObligatedHours: 0,
          status: "active",
        },
      ],
      matchedSlotsCount: 0,
    },
  ],
  draftAssignments: [
    {
      id: "draft-1",
      academicYearId: "y1",
      personnelId: "p1",
      fullName: "فاطمه حسینی",
      nationalCode: "0012345679",
      gender: "زن",
      orgUnitId: "s1",
      unitCode: "1001",
      unitName: "دبیرستان پسرانه بهار",
      unitType: "school",
      unitGenderType: "پسرانه",
      roleType: "teacher",
      positionId: null,
      positionTitle: "دبیر",
      teachingDisciplineId: "d-math",
      disciplineName: "ریاضی",
      decreeNumber: null,
      obligatedHours: 6,
      nonObligatedHours: 0,
      totalHours: 6,
      notes: null,
      updatedAt: new Date().toISOString(),
    },
  ],
  summary: {
    schoolOpenSlotCount: 1,
    schoolOfficialShortageHours: 18,
    schoolSimulatedShortageHours: 12,
    schoolDraftCoveredCount: 0,
    adminOpenSlotCount: 0,
    adminOfficialShortageHours: 0,
    availableStaffCount: 1,
    availableOfficialHours: 24,
    availableSimulatedHours: 24,
    poolStaffCount: 1,
    poolHoursTotal: 24,
    manualPoolStaffCount: 1,
    manualPoolHours: 24,
    autoPoolStaffCount: 0,
    autoPoolHours: 0,
    unmatchedSchoolSlotCount: 1,
    draftCount: 1,
    draftHoursTotal: 6,
  },
};

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
    };
  }
});

beforeEach(() => {
  redirectMock.mockClear();
  pushMock.mockClear();
  getCurrentUserMock.mockReset();
  getWorkbenchMock.mockReset();
  listYearsMock.mockReset();
  listDisciplinesMock.mockReset();
  listCatalogsMock.mockReset();
  quickAssignMock.mockReset();
  addQualMock.mockReset();

  listYearsMock.mockResolvedValue([sampleData.academicYear]);
  listDisciplinesMock.mockResolvedValue([
    { id: "d-math", name: "ریاضی" },
    { id: "d-art", name: "هنر" },
  ]);
  listCatalogsMock.mockResolvedValue({
    education_level: [{ value: "متوسطه دوره اول", label: "متوسطه دوره اول" }],
    gender_type: [
      { value: "پسرانه", label: "پسرانه" },
      { value: "دخترانه", label: "دخترانه" },
    ],
    reduction_reason: [],
  });
});

afterEach(cleanup);

describe("StaffingPage & StaffingWorkbench", () => {
  it("redirects when user lacks org_units:view or personnel:view", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...editorUser,
      permissions: ["org_units:view"],
    });

    await expect(
      StaffingPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("renders KPIs, mode switcher, no in-page tabs, and unrelated/gender mismatch tags in MatchDialog", () => {
    render(
      <StaffingWorkbench
        section="slots"
        data={sampleData}
        years={[sampleData.academicYear!]}
        educationLevels={[{ value: "متوسطه دوره اول", label: "متوسطه دوره اول" }]}
        genderTypes={[{ value: "پسرانه", label: "پسرانه" }]}
        disciplines={[{ id: "d-math", name: "ریاضی" }]}
        reductionReasons={[]}
        canEdit={true}
        canExport={true}
      />
    );

    expect(screen.getByText("جای‌های خالی مدارس")).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("استخر نیرو")).toBeTruthy();
    expect(screen.getByText("پیش‌نویس‌های آماده")).toBeTruthy();
    expect(screen.getAllByText("۱۲ ساعت").length).toBeGreaterThan(0);

    // Switch mode to official -> shows 18h official shortage.
    fireEvent.click(screen.getByRole("button", { name: "رسمی" }));
    expect(screen.getAllByText("۱۸ ساعت").length).toBeGreaterThan(0);

    // Open MatchDialog for slot.
    fireEvent.click(screen.getAllByRole("button", { name: "یافتن نیرو" })[0]);
    expect(screen.getByText(/یافتن نیرو برای دبیرستان پسرانه بهار/)).toBeTruthy();

    // Unrelated teacher hidden until toggle is turned on.
    expect(screen.queryByText("فاطمه حسینی")).toBeNull();
    fireEvent.click(screen.getByLabelText("نمایش غیرمرتبط‌ها"));
    expect(screen.getByText("فاطمه حسینی")).toBeTruthy();
    expect(screen.getByText("غیرمرتبط")).toBeTruthy();
    expect(screen.getByText("عدم تطابق جنسیت")).toBeTruthy();
    expect(screen.getByText("استخر دستی")).toBeTruthy();
    expect(screen.getByText("برآورد سابقه (≥۲۰ سال)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "ثبت ابلاغ" })).toBeTruthy();
  });

  it("shows soft quota warning badge on exhausted HR index slots without blocking placement", () => {
    const counselorSlot = {
      ...sampleData.openSlots[0],
      key: "s1::counselor::none",
      roleType: "counselor" as const,
      teachingDisciplineId: null,
      disciplineKey: "none",
      disciplineName: null,
    };
    render(
      <StaffingWorkbench
        section="slots"
        data={{ ...sampleData, openSlots: [counselorSlot] }}
        years={[sampleData.academicYear!]}
        educationLevels={[]}
        genderTypes={[]}
        disciplines={[]}
        reductionReasons={[]}
        hrIndexRows={[
          {
            id: "idx-c",
            academicYearId: "y1",
            rowNumber: 1,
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
            updatedAt: new Date(),
          },
        ]}
        canEdit={true}
        canExport={false}
      />
    );

    expect(screen.getAllByText(/مازاد بر شاخص ۸۰٪/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "یافتن نیرو" })[0]);
    expect(screen.getByRole("note").textContent).toContain("هشدار سقف شاخص");
    expect(screen.getByRole("note").textContent).toContain("ثبت ابلاغ مسدود نمی‌شود");
  });

  it("hides mutation controls for read-only users", () => {
    render(
      <StaffingWorkbench
        section="drafts"
        data={sampleData}
        years={[sampleData.academicYear!]}
        educationLevels={[]}
        genderTypes={[]}
        disciplines={[]}
        reductionReasons={[]}
        canEdit={false}
        canExport={false}
      />
    );

    expect(screen.queryByRole("button", { name: /نهایی‌سازی/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /خروجی اکسل/ })).toBeNull();
  });

  it("quickAssignAction creates assignment and optionally adds discipline qualification", async () => {
    getCurrentUserMock.mockResolvedValue(editorUser);
    quickAssignMock.mockResolvedValue({ id: "new-asg-1" });
    addQualMock.mockResolvedValue({ added: true });

    const res = await quickAssignAction({
      academicYearId: "y1",
      personnelId: "p1",
      orgUnitId: "s1",
      roleType: "teacher",
      teachingDisciplineId: "d-math",
      obligatedHours: "6",
      nonObligatedHours: "0",
      status: "draft",
      addToQualified: true,
    });

    expect(res.ok).toBe(true);
    expect(quickAssignMock).toHaveBeenCalledTimes(1);
    expect(addQualMock).toHaveBeenCalledWith(editorUser, "p1", "d-math", "127.0.0.1");
  });

  it("renders categorized shortage, surplus, and overlap analytics on /reports/analysis with sidebar route drill-downs", () => {
    const analysisOpenSlots = [
      ...sampleData.openSlots,
      {
        ...sampleData.openSlots[0],
        key: "s1::other::d-services",
        roleType: "other" as const,
        teachingDisciplineId: "d-services",
        disciplineKey: "d-services",
        disciplineName: "خدمات",
        requiredHours: 24,
        activeAssignedHours: 0,
        draftAssignedHours: 0,
        officialShortageHours: 24,
        simulatedShortageHours: 24,
      },
    ];

    render(
      <StaffingAnalysisView
        academicYear={sampleData.academicYear}
        years={[sampleData.academicYear!]}
        openSlots={analysisOpenSlots}
        surplusSlots={[
          ...sampleData.surplusSlots,
          {
            key: "s-surp::teacher::d-math",
            orgUnitId: "s-surp",
            unitCode: "2002",
            unitName: "دبیرستان مازاد نمونه",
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
            activeObligatedHours: 36,
            activeNonObligatedHours: 0,
            activeAssignedHours: 36,
            draftAssignedHours: 0,
            officialSurplusHours: 12,
            simulatedSurplusHours: 12,
          },
        ]}
        candidates={sampleData.candidates}
        hrIndexesSummary={{
          totalRows: 35,
          nonZeroRows: 15,
          zeroRows: 20,
          availableRows: 7,
          fullRows: 8,
          exceededRows: 0,
          changeRequestRows: 0,
          person: {
            rowCount: 14,
            nonZeroRowCount: 9,
            allocated: 74,
            used: 67,
            remaining: 7,
            changeRequest: 0,
          },
          hour: {
            rowCount: 21,
            nonZeroRowCount: 6,
            allocated: 509,
            used: 491,
            remaining: 18,
            changeRequest: 0,
          },
        }}
        canExport={true}
      />
    );

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("تحلیل کمبود و مازاد ابلاغ‌ها")).toBeTruthy();
    expect(screen.getByText("سقف شاخص‌های نیروی انسانی منطقه")).toBeTruthy();
    expect(screen.getByRole("link", { name: /مشاهده و مدیریت شاخص‌ها/ })).toBeTruthy();
    expect(screen.getByText("فیلتر تجمعی موضوع شغلی")).toBeTruthy();
    expect(screen.getByText("دسته‌بندی کمبود مدارس")).toBeTruthy();
    expect(screen.getByText("مازاد واحدهای اداری و استخرها")).toBeTruthy();
    expect(screen.getByText("استخر متعهدین")).toBeTruthy();
    expect(screen.getByText("هم‌پوشانی قابل جابه‌جایی (دقیقاً هم‌رشته)")).toBeTruthy();

    // Default low-noise preset hides services automatically on first visit.
    const filterBar = screen.getByLabelText("فیلتر تجمعی موضوع شغلی");
    const servicesChip = within(filterBar).getByRole("button", {
      name: /خدمات و پشتیبانی/,
    });
    const summary = screen.getByLabelText("خلاصه کمبود و مازاد");
    expect(servicesChip.getAttribute("aria-pressed")).toBe("false");
    expect(within(summary).getByText("۱۸ ساعت")).toBeTruthy();

    // Switching to raw data shows all 42 hours.
    fireEvent.click(within(filterBar).getByRole("button", { name: "همه (داده خام)" }));
    expect(servicesChip.getAttribute("aria-pressed")).toBe("true");
    expect(within(summary).getByText("۴۲ ساعت")).toBeTruthy();

    fireEvent.click(within(filterBar).getByRole("button", { name: "بدون خدمات" }));
    expect(servicesChip.getAttribute("aria-pressed")).toBe("false");
    expect(within(summary).getByText("۱۸ ساعت")).toBeTruthy();
    expect(screen.queryByText("ذخیره‌شده به‌عنوان پیش‌فرض")).toBeNull();
    expect(within(filterBar).getByRole("button", { name: /بازنشانی/ })).toBeTruthy();

    // Excluding parent category also marks its child discipline chips as excluded inside the granular panel.
    fireEvent.click(
      within(filterBar).getByRole("button", { name: /فیلتر دقیق عنوان و سمت/ })
    );
    const childServicesChip = within(filterBar).getByRole("button", {
      name: /^خدمات\s*\(سایر\)/,
    });
    expect(childServicesChip.getAttribute("aria-pressed")).toBe("false");
    expect((childServicesChip as HTMLButtonElement).disabled).toBe(true);

    // Persistence check: saved exclusion survives remount via localStorage v2.
    const stored = JSON.parse(
      window.localStorage.getItem("payesh:analysis-filters:v2") ?? "{}"
    );
    expect(stored.excludedThemes).toEqual(["services"]);

    fireEvent.click(within(filterBar).getByRole("button", { name: "همه (داده خام)" }));
    expect(servicesChip.getAttribute("aria-pressed")).toBe("true");
    expect(within(summary).getByText("۴۲ ساعت")).toBeTruthy();

    // Granular row quick-hide excludes just one discipline and updates totals.
    fireEvent.click(screen.getByRole("button", { name: /مخفی‌کردن خدمات/ }));
    expect(within(summary).getByText("۱۸ ساعت")).toBeTruthy();
    fireEvent.click(within(filterBar).getByRole("button", { name: "بازنشانی" }));
    expect(within(summary).getByText("۴۲ ساعت")).toBeTruthy();

    // Clicking school surplus hours inside the overlap table opens the exact unit drilldown dialog.
    const overlapSection = screen
      .getByText("هم‌پوشانی قابل جابه‌جایی (دقیقاً هم‌رشته)")
      .closest("section")!;
    fireEvent.click(within(overlapSection).getByRole("button", { name: "۱۲ ساعت" }));
    expect(screen.getByText("مازاد مدارس · دبیر / آموزگار · ریاضی")).toBeTruthy();
    expect(screen.getByRole("link", { name: "دبیرستان مازاد نمونه" })).toBeTruthy();
    expect(screen.getByText("2002").getAttribute("dir")).toBe("ltr");

    fireEvent.click(screen.getByRole("button", { name: "مشاهده همه نیروهای استخر" }));
    expect(pushMock).toHaveBeenCalledWith(
      "/staffing/candidates?year=y1&poolFilter=any_pool&capacity=all"
    );
  });

  it("updates role filter to separate honaramooz, ostadkar, and teacher position titles", () => {
    const dabirSlot = {
      ...sampleData.openSlots[0],
      key: "s1::teacher::d-math",
      unitName: "دبیرستان الف",
      roleType: "teacher" as const,
      teachingTrack: "general" as const,
      positionTitles: ["دبیر"],
      disciplineName: "ریاضی",
    };
    const honarSlot = {
      ...sampleData.openSlots[0],
      key: "s2::teacher::d-net::honaramooz",
      orgUnitId: "s2",
      unitCode: "2002",
      unitName: "هنرستان ب",
      roleType: "teacher" as const,
      teachingTrack: "honaramooz" as const,
      positionTitles: ["هنرآموز"],
      disciplineName: "شبکه و نرم افزار رایانه",
    };
    const ostadSlot = {
      ...sampleData.openSlots[0],
      key: "s2::teacher::d-net::ostadkar",
      orgUnitId: "s2",
      unitCode: "2002",
      unitName: "هنرستان ج",
      roleType: "teacher" as const,
      teachingTrack: "ostadkar" as const,
      positionTitles: ["استادکار"],
      disciplineName: "شبکه و نرم افزار رایانه",
    };

    const items = buildRoleFilterItems([dabirSlot, honarSlot, ostadSlot]);
    expect(items.slice(0, 5)).toEqual([
      { value: "", label: "همه نقش‌ها" },
      { value: "principal", label: "مدیر" },
      { value: "vice_principal", label: "معاون" },
      { value: "teacher", label: "تدریس (همه رده‌ها)" },
      { value: "track:honaramooz", label: "هنرآموز" },
    ]);
    expect(items.slice(5, 7)).toEqual([
      { value: "track:ostadkar", label: "استادکار" },
      { value: "pos:دبیر", label: "دبیر" },
    ]);

    expect(matchesSlotRoleFilter(ostadSlot, "track:ostadkar")).toBe(true);
    expect(matchesSlotRoleFilter(honarSlot, "track:ostadkar")).toBe(false);
    expect(matchesSlotRoleFilter(dabirSlot, "pos:دبیر")).toBe(true);
    expect(matchesSlotRoleFilter(honarSlot, "pos:دبیر")).toBe(false);
    expect(matchesSlotRoleFilter(ostadSlot, "teacher")).toBe(true);

    render(
      <StaffingWorkbench
        section="slots"
        initialFilters={{ slotRole: "track:ostadkar" }}
        data={{ ...sampleData, openSlots: [dabirSlot, honarSlot, ostadSlot] }}
        years={[sampleData.academicYear!]}
        educationLevels={[]}
        genderTypes={[]}
        disciplines={[]}
        reductionReasons={[]}
        canEdit={false}
        canExport={false}
      />
    );

    const slotsSection = screen.getByRole("region", { name: "جای‌های خالی مدارس" });
    expect(within(slotsSection).getAllByText("هنرستان ج").length).toBeGreaterThan(0);
    expect(within(slotsSection).queryByText("دبیرستان الف")).toBeNull();
    expect(within(slotsSection).queryByText("هنرستان ب")).toBeNull();
  });
});
