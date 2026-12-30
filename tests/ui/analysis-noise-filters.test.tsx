// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { StaffingAnalysisView } from "@/app/(portal)/reports/analysis/staffing-analysis-view";
import {
  ANALYSIS_FILTERS_STORAGE_KEY,
  LEGACY_ANALYSIS_FILTERS_STORAGE_KEY,
} from "@/app/(portal)/reports/analysis/components/analysis-shared";
import type { HrIndexRow } from "@/modules/hr-indexes/shared";
import type { SurplusSlotItem } from "@/modules/staffing/analytics";
import type { OpenSlotItem } from "@/modules/staffing/matcher";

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
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(cleanup);

const openSlots: OpenSlotItem[] = [
  {
    key: "s1::teacher::pe",
    orgUnitId: "s1",
    unitCode: "1001",
    unitName: "دبیرستان دولتی نمونه",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "متوسطه دوره اول",
    genderType: "پسرانه",
    governanceType: "دولتی",
    studentCount: 180,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "teacher",
    teachingDisciplineId: "d-pe",
    disciplineKey: "d-pe",
    disciplineName: "تربیت بدنی",
    requiredHours: 18,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 18,
    simulatedShortageHours: 18,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
  },
  {
    key: "s2::teacher::auto",
    orgUnitId: "s2",
    unitCode: "1002",
    unitName: "هنرستان کاردانش",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "متوسطه دوره دوم کاردانش",
    genderType: "پسرانه",
    governanceType: "دولتی",
    studentCount: 70,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "teacher",
    positionTitles: ["هنرآموز", "استادکار"],
    teachingDisciplineId: "d-auto",
    disciplineKey: "d-auto",
    disciplineName: "تعمیر موتور و برق خودرو",
    requiredHours: 24,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 24,
    simulatedShortageHours: 24,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
  },
  {
    key: "s3::principal::none",
    orgUnitId: "s3",
    unitCode: "1003",
    unitName: "مدرسه غیردولتی الف",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "ابتدایی",
    genderType: "دخترانه",
    governanceType: "غیردولتی",
    studentCount: 90,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "principal",
    teachingDisciplineId: null,
    disciplineKey: "none",
    disciplineName: null,
    requiredHours: 36,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 36,
    simulatedShortageHours: 36,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
  },
  {
    key: "s4::other::svc",
    orgUnitId: "s4",
    unitCode: "1004",
    unitName: "دبستان خدمات",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "ابتدایی",
    genderType: "مختلط",
    governanceType: "دولتی",
    studentCount: 40,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "other",
    teachingDisciplineId: "d-svc",
    disciplineKey: "d-svc",
    disciplineName: "خدمات",
    requiredHours: 72,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 72,
    simulatedShortageHours: 72,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
  },
  {
    key: "s5::other::health",
    orgUnitId: "s5",
    unitCode: "1005",
    unitName: "دبستان سلامت",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "ابتدایی",
    genderType: "دخترانه",
    governanceType: "دولتی",
    studentCount: 120,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "other",
    positionIds: ["pos-health"],
    teachingDisciplineId: "d-hlth",
    disciplineKey: "d-hlth",
    disciplineName: "مراقب سلامت مدارس",
    requiredHours: 12,
    activeAssignedHours: 0,
    draftAssignedHours: 0,
    officialShortageHours: 12,
    simulatedShortageHours: 12,
    matchedCandidatesCount: 0,
    directOrQualifiedCount: 0,
  },
];

const surplusSlots: SurplusSlotItem[] = [
  {
    key: "s1::teacher::pe-ms",
    orgUnitId: "s1",
    unitCode: "1001",
    unitName: "دبیرستان دولتی نمونه",
    unitType: "school",
    unitSubtype: "مدرسه",
    educationLevel: "متوسطه دوره اول",
    genderType: "پسرانه",
    governanceType: "دولتی",
    studentCount: 180,
    isPoolUnit: false,
    poolSource: "none",
    roleType: "teacher",
    teachingDisciplineId: "d-pe-ms",
    disciplineKey: "d-pe-ms",
    disciplineName: "تربیت بدنی (متوسطه اول )",
    requiredHours: 0,
    activeObligatedHours: 18,
    activeNonObligatedHours: 0,
    activeAssignedHours: 18,
    draftAssignedHours: 0,
    officialSurplusHours: 18,
    simulatedSurplusHours: 18,
  },
];

const hrRows: HrIndexRow[] = [
  {
    id: "h1",
    academicYearId: "y1",
    rowNumber: 1,
    districtCode: "9901",
    districtName: "آزمایشی",
    title: "مراقب سلامت مدارس (نفر)",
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
    updatedAt: new Date(),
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
    updatedAt: new Date(),
  },
];

describe("StaffingAnalysisView optional noise reduction", () => {
  it("defaults to low-noise preset, displays hidden banner and quota hints, and restores raw data in one click", () => {
    render(
      <StaffingAnalysisView
        academicYear={{ id: "y1", code: "1405-1406", title: "۱۴۰۵–۱۴۰۶", isCurrent: true }}
        years={[{ id: "y1", code: "1405-1406", title: "۱۴۰۵–۱۴۰۶", isCurrent: true }]}
        openSlots={openSlots}
        surplusSlots={surplusSlots}
        candidates={[]}
        hrIndexRows={hrRows}
        canExport={false}
      />
    );

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();

    // Default low-noise hides services (72) + non-public (36) + exhausted health (12) = 120h
    // and reconciles PE (18h) -> leaves only 24h vocational shortage!
    expect(screen.getAllByText("۲۴ ساعت").length).toBeGreaterThan(0);
    expect(screen.getByRole("status").textContent).toContain("۱۲۰ ساعت");
    expect(screen.getByRole("status").textContent).toContain("۱۸ ساعت");
    expect(screen.getByText("وضعیت سقف شاخص‌های متصل (مازاد بر مجوز مؤثر)")).toBeTruthy();
    expect(screen.getAllByText(/مانده شاخص \(۸۰٪\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("هنرآموز / استادکار").length).toBeGreaterThan(0);
    expect(screen.getByText(/۷۰ دانش‌آموز/)).toBeTruthy();

    // At 100% override, counselor shows +1 remaining instead of -1 at 80%.
    fireEvent.click(screen.getByRole("button", { name: "۱۰۰٪" }));
    expect(screen.getAllByText(/مانده شاخص \(۱۰۰٪\)/).length).toBeGreaterThan(0);

    // Switch to raw data -> total becomes 18+24+36+72+12 = 162h and hidden banner disappears.
    fireEvent.click(screen.getByRole("button", { name: "همه (داده خام)" }));
    expect(screen.getAllByText("۱۶۲ ساعت").length).toBeGreaterThan(0);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getAllByText("غیردولتی").length).toBeGreaterThan(0);

    // Filter minimum students >= 100 -> leaves PE (18h, 180 stu) + health (12h, 120 stu) = 30h.
    fireEvent.click(screen.getByRole("button", { name: "≥ ۱۰۰" }));
    expect(screen.getAllByText("۳۰ ساعت").length).toBeGreaterThan(0);

    // Re-applying low-noise preset persists v2 state in localStorage.
    fireEvent.click(screen.getByRole("button", { name: "نمای کم‌نویز" }));
    expect(screen.getAllByText("۲۴ ساعت").length).toBeGreaterThan(0);
    expect(window.localStorage.getItem(ANALYSIS_FILTERS_STORAGE_KEY)).toBeTruthy();
  });

  it("migrates legacy v1 excludedThemes without forcing v2 noise toggles", () => {
    window.localStorage.setItem(
      LEGACY_ANALYSIS_FILTERS_STORAGE_KEY,
      JSON.stringify({ excludedThemes: ["services"], excludedDisciplineKeys: [] })
    );

    render(
      <StaffingAnalysisView
        academicYear={{ id: "y1", code: "1405-1406", title: "۱۴۰۵–۱۴۰۶", isCurrent: true }}
        years={[{ id: "y1", code: "1405-1406", title: "۱۴۰۵–۱۴۰۶", isCurrent: true }]}
        openSlots={openSlots}
        surplusSlots={surplusSlots}
        candidates={[]}
        hrIndexRows={hrRows}
        canExport={false}
      />
    );

    // Raw minus services (72h) = 90h (v2 noise toggles stay off from v1 migration).
    expect(screen.getAllByText("۹۰ ساعت").length).toBeGreaterThan(0);
  });
});
