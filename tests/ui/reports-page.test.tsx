// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirectMock,
  getCurrentUserMock,
  listSavedReportsMock,
  executeReportMock,
  saveReportTemplateMock,
  deleteSavedReportMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listSavedReportsMock: vi.fn(),
  executeReportMock: vi.fn(),
  saveReportTemplateMock: vi.fn(),
  deleteSavedReportMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("@/modules/reporting/saved-reports", () => ({
  listSavedReports: listSavedReportsMock,
  saveReportTemplate: saveReportTemplateMock,
  deleteSavedReport: deleteSavedReportMock,
}));
vi.mock("@/modules/reporting/query-engine", () => ({
  executeReport: executeReportMock,
}));

import ReportsPage from "@/app/(portal)/reports/page";

const user = {
  id: "u1",
  username: "exec",
  nationalCode: "6250035990",
  mobile: "09211351330",
  fullName: "مدیر منطقه",
  mustChangePassword: false,
  roleKeys: ["executive"],
  permissions: ["reports:view", "reports:export", "org_units:view", "personnel:view"],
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
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
  listSavedReportsMock.mockResolvedValue([
    {
      id: "sr-1",
      title: "مدارس فعال",
      description: null,
      datasetKey: "org_units",
      querySpec: { columns: ["unit_code", "name"], filters: [] },
      isShared: false,
      ownerId: "u1",
    },
  ]);
  executeReportMock.mockResolvedValue({
    dataset: "org_units",
    title: "واحدهای سازمانی و مدارس",
    columns: [
      { key: "unit_code", field: "unit_code", label: "کد واحد", type: "string" },
      { key: "name", field: "name", label: "نام واحد سازمانی", type: "string" },
    ],
    rows: [{ unit_code: "1001", name: "دبستان نمونه" }],
    total: 1,
    page: 1,
    pageSize: 50,
  });
});

afterEach(cleanup);

describe("ReportsPage", () => {
  it("renders permitted datasets, saved report chips, and executes a report", async () => {
    render(await ReportsPage());

    expect(screen.getByText("گزارش‌ها و خروجی اکسل")).toBeTruthy();
    expect(screen.getByText("مدارس فعال")).toBeTruthy();
    expect(screen.getByRole("button", { name: /خروجی Excel/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /اجرای گزارش/ }));

    await waitFor(() => {
      expect(screen.getByText("دبستان نمونه")).toBeTruthy();
      expect(screen.getByText("1001").getAttribute("dir")).toBe("ltr");
    });
  });

  it("hides Excel export button without reports:export", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...user,
      permissions: ["reports:view", "org_units:view"],
    });

    render(await ReportsPage());

    expect(screen.queryByRole("button", { name: /خروجی Excel/ })).toBeNull();
  });

  it("redirects users without reports:view", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(ReportsPage()).rejects.toThrow("NEXT_REDIRECT:/");
  });
});
