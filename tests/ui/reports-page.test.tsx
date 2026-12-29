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
  toastWarning,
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
  toastWarning: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError, warning: toastWarning },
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
    expect(screen.getByText("مجموعه داده")).toBeTruthy();
    expect(screen.queryByText(/Dataset/)).toBeNull();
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

  it("round-trips saved grouped reports with aggregates, HAVING and IN filters", async () => {
    listSavedReportsMock.mockResolvedValue([
      {
        id: "sr-agg",
        title: "گزارش تجمعی",
        description: null,
        datasetKey: "org_units",
        querySpec: {
          columns: [
            "unit_type",
            { field: "student_count", aggregate: "sum", alias: "sum_students" },
          ],
          filters: [
            {
              field: "unit_type",
              operator: "in",
              value: ["school", "admin_unit"],
            },
          ],
          groupBy: ["unit_type"],
          having: [
            {
              field: "student_count",
              aggregate: "sum",
              operator: "gt",
              value: 0,
            },
          ],
          orderBy: [{ field: "sum_students", direction: "desc" }],
        },
        isShared: false,
        ownerId: "u1",
      },
    ]);

    render(await ReportsPage());

    fireEvent.click(screen.getByRole("button", { name: "گزارش تجمعی" }));
    fireEvent.click(screen.getByRole("button", { name: /اجرای گزارش/ }));

    await waitFor(() => expect(executeReportMock).toHaveBeenCalledTimes(1));
    const submittedSpec = executeReportMock.mock.calls[0][1];
    expect(submittedSpec).toMatchObject({
      dataset: "org_units",
      columns: [
        "unit_type",
        { field: "student_count", aggregate: "sum", alias: "sum_students" },
      ],
      filters: [
        {
          field: "unit_type",
          operator: "in",
          value: ["school", "admin_unit"],
        },
      ],
      groupBy: ["unit_type"],
      having: [
        {
          field: "student_count",
          aggregate: "sum",
          operator: "gt",
          value: 0,
        },
      ],
      orderBy: [{ field: "sum_students", direction: "desc" }],
      page: 1,
      pageSize: 50,
    });
  });

  it("warns when the Excel export hits the row cap", async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const createUrlDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL"
    );
    const revokeUrlDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "revokeObjectURL"
    );
    Object.defineProperty(URL, "createObjectURL", {
      value: vi.fn(() => "blob:test"),
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: vi.fn(),
      configurable: true,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      headers: new Headers({
        "Content-Disposition":
          'attachment; filename="payesh-org_units-1405-01-01.xlsx"',
        "X-Export-Truncated": "true",
      }),
      blob: async () => new Blob(["xlsx"]),
    } as Response);

    try {
      render(await ReportsPage());
      fireEvent.click(screen.getByRole("button", { name: /خروجی Excel/ }));

      await waitFor(() =>
        expect(toastWarning).toHaveBeenCalledWith(
          expect.stringContaining("حداکثر ۵٬۰۰۰ سطر")
        )
      );
      expect(toastSuccess).not.toHaveBeenCalledWith(
        "فایل اکسل آماده و دانلود شد."
      );
    } finally {
      fetchSpy.mockRestore();
      clickSpy.mockRestore();
      if (createUrlDescriptor) {
        Object.defineProperty(URL, "createObjectURL", createUrlDescriptor);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (revokeUrlDescriptor) {
        Object.defineProperty(URL, "revokeObjectURL", revokeUrlDescriptor);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    }
  });

  it("keeps previous report results visible when switching dataset until re-running", async () => {
    render(await ReportsPage());

    // Run initial org_units report
    fireEvent.click(screen.getByRole("button", { name: /اجرای گزارش/ }));
    await waitFor(() => {
      expect(screen.getByText("دبستان نمونه")).toBeTruthy();
    });

    // Switch dataset dropdown to personnel without clicking اجرا
    fireEvent.click(screen.getByRole("combobox", { name: "انتخاب مجموعه داده" }));
    fireEvent.click(screen.getByRole("option", { name: "پرسنل مدارس و اداری" }));

    // Previous results stay intact with a subtle notice
    expect(screen.getByText("دبستان نمونه")).toBeTruthy();
    expect(
      screen.getByText(/نتایج نمایش‌داده‌شده مربوط به «واحدهای سازمانی و مدارس» است/)
    ).toBeTruthy();

    // Only updates after clicking اجرای گزارش again
    executeReportMock.mockResolvedValueOnce({
      dataset: "personnel",
      title: "پرسنل مدارس و اداری",
      columns: [
        { key: "full_name", field: "full_name", label: "نام و نام خانوادگی", type: "string" },
      ],
      rows: [{ full_name: "همکار آزمایشی" }],
      total: 1,
      page: 1,
      pageSize: 50,
    });
    fireEvent.click(screen.getByRole("button", { name: /اجرای گزارش/ }));
    await waitFor(() => {
      expect(screen.getByText("همکار آزمایشی")).toBeTruthy();
      expect(screen.queryByText("دبستان نمونه")).toBeNull();
    });
  });

  it("redirects users without reports:view", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(ReportsPage()).rejects.toThrow("NEXT_REDIRECT:/");
  });
});
