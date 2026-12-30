// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirectMock,
  pushMock,
  refreshMock,
  getCurrentUserMock,
  listYearsMock,
  listHrIndexesMock,
  upsertHrIndexMock,
  updateHrIndexMock,
  deleteHrIndexMock,
  importHrIndexesMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  listYearsMock: vi.fn(),
  listHrIndexesMock: vi.fn(),
  upsertHrIndexMock: vi.fn(),
  updateHrIndexMock: vi.fn(),
  deleteHrIndexMock: vi.fn(),
  importHrIndexesMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listYearsMock,
  listPositions: async () => [{ id: "pos-1", title: "مشاور مدرسه" }],
}));
vi.mock("@/modules/hr-indexes/service", async () => {
  const actual = await vi.importActual<
    typeof import("@/modules/hr-indexes/service")
  >("@/modules/hr-indexes/service");
  return {
    ...actual,
    listHrIndexes: listHrIndexesMock,
    upsertHrIndex: upsertHrIndexMock,
    updateHrIndex: updateHrIndexMock,
    deleteHrIndex: deleteHrIndexMock,
    importHrIndexes: importHrIndexesMock,
  };
});

import HrIndexesPage from "@/app/(portal)/reports/indexes/page";
import { saveHrIndexAction } from "@/app/(portal)/reports/indexes/actions";
import { summarizeHrIndexes, type HrIndexRow } from "@/modules/hr-indexes/service";

const editorUser = {
  id: "u1",
  username: "editor",
  nationalCode: "0010350829",
  mobile: "09120000001",
  fullName: "کارشناس شاخص",
  mustChangePassword: false,
  roleKeys: ["hr_specialist"],
  permissions: ["reports:view", "reports:export", "org_units:view", "org_units:edit"],
};

const sampleRows: HrIndexRow[] = [
  {
    id: "idx-1",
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
    notes: null,
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  },
  {
    id: "idx-2",
    academicYearId: "y1",
    rowNumber: 2,
    districtCode: "9901",
    districtName: "آزمایشی",
    title: "کلاس تجمیعی (ساعت)",
    unit: "hour",
    allocatedValue: 0,
    usedValue: 0,
    remainingValue: 0,
    changeRequestValue: 0,
    utilizationPercent: null,
    status: "zero",
    notes: null,
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  },
];

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(editorUser);
  listYearsMock.mockResolvedValue([
    { id: "y1", code: "1405-1406", title: "سال تحصیلی ۱۴۰۵-۱۴۰۶", isCurrent: true },
  ]);
  listHrIndexesMock.mockResolvedValue({
    academicYear: { id: "y1", code: "1405-1406", title: "سال تحصیلی ۱۴۰۵-۱۴۰۶" },
    rows: sampleRows,
    summary: summarizeHrIndexes(sampleRows),
  });
  upsertHrIndexMock.mockResolvedValue(sampleRows[0]);
});

afterEach(cleanup);

describe("HrIndexesPage", () => {
  it("renders separate person and hour KPIs, shows zero rows by default, and has no in-page tabs", async () => {
    render(await HrIndexesPage({ searchParams: Promise.resolve({}) }));

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("شاخص‌های نیروی انسانی")).toBeTruthy();
    expect(screen.getByText("۸ نفر")).toBeTruthy();
    expect(screen.getByText("۰ ساعت")).toBeTruthy();
    expect(screen.getByText("۲ ردیف")).toBeTruthy();
    expect(screen.getAllByText("مشاور مدارس (نفر)").length).toBeGreaterThan(0);
    expect(screen.getAllByText("کلاس تجمیعی (ساعت)").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/سقف ۸۰٪/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("مازاد بر شاخص").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /خروجی Excel/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /شاخص جدید/ })).toBeTruthy();
  });

  it("filters rows by search query and hides edit controls for read-only users", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...editorUser,
      permissions: ["reports:view", "org_units:view"],
    });

    render(await HrIndexesPage({ searchParams: Promise.resolve({}) }));

    expect(screen.queryByRole("button", { name: /شاخص جدید/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /ورود از فایل/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /خروجی Excel/ })).toBeNull();

    fireEvent.change(screen.getByLabelText("جست‌وجوی شاخص"), {
      target: { value: "تجمیعی" },
    });

    await waitFor(() => {
      expect(screen.queryByText("مشاور مدارس (نفر)")).toBeNull();
      expect(screen.getAllByText("کلاس تجمیعی (ساعت)").length).toBeGreaterThan(0);
    });
  });

  it("saves new index row via saveHrIndexAction", async () => {
    const res = await saveHrIndexAction({
      academicYearId: "11111111-1111-4111-8111-111111111111",
      title: "مشاور مدارس (نفر)",
      unit: "person",
      allocatedValue: 8,
      usedValue: 7,
      changeRequestValue: 0,
    });

    expect(res.ok).toBe(true);
    expect(upsertHrIndexMock).toHaveBeenCalledTimes(1);
    expect(revalidatePathMock).toHaveBeenCalledWith("/reports/indexes");
    expect(revalidatePathMock).toHaveBeenCalledWith("/reports/analysis");
  });

  it("redirects users without reports:view or org_units:view", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...editorUser,
      permissions: ["reports:view"],
    });

    await expect(
      HrIndexesPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
  });
});
