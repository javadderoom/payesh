// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { redirectMock, getCurrentUserMock, getDashboardStatsMock } = vi.hoisted(
  () => ({
    redirectMock: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    }),
    getCurrentUserMock: vi.fn(),
    getDashboardStatsMock: vi.fn(),
  })
);

vi.mock("next/navigation", () => ({ redirect: redirectMock }));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/reporting/dashboard-stats", () => ({
  getDashboardStats: getDashboardStatsMock,
}));

import DashboardPage from "@/app/(portal)/page";

beforeAll(() => {
  // glisse measures its glass surfaces; jsdom has no layout engine.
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
  redirectMock.mockClear();
  getCurrentUserMock.mockReset();
  getDashboardStatsMock.mockReset();
  getCurrentUserMock.mockResolvedValue({ id: "u1", permissions: [] });
});

afterEach(cleanup);

const fullStats = {
  academicYearCode: "1405-1406",
  orgUnits: { total: 7, schools: 5, adminUnits: 2 },
  personnelTotal: 25,
  activeAssignments: 40,
  staffing: {
    requiredHours: 120,
    assignedHours: 96,
    shortageHours: 24,
    surplusHours: 0,
  },
};

describe("DashboardPage", () => {
  it("shows KPI cards and the shortage alert", async () => {
    getDashboardStatsMock.mockResolvedValue(fullStats);

    render(await DashboardPage());

    expect(screen.getByText("واحدهای سازمانی")).toBeTruthy();
    expect(screen.getByText("۷")).toBeTruthy();
    expect(screen.getByText("۵ مدرسه و ۲ واحد اداری")).toBeTruthy();
    expect(screen.getByText("۲۵")).toBeTruthy();
    expect(screen.getByText("۴۰")).toBeTruthy();
    expect(screen.getByText(/۲۴ ساعت کسری/)).toBeTruthy();
    expect(screen.queryByText(/مازاد:/)).toBeNull();
    expect(screen.getByText("1405-1406")).toBeTruthy();
  });

  it("renders only the blocks the user may see", async () => {
    getDashboardStatsMock.mockResolvedValue({
      academicYearCode: "1405-1406",
      orgUnits: null,
      personnelTotal: 3,
      activeAssignments: 0,
      staffing: null,
    });

    render(await DashboardPage());

    expect(screen.getByText("پرسنل")).toBeTruthy();
    expect(screen.queryByText("واحدهای سازمانی")).toBeNull();
    expect(screen.queryByText("تراز ساعتی سال تحصیلی جاری")).toBeNull();
  });

  it("explains when the user has no permitted block at all", async () => {
    getDashboardStatsMock.mockResolvedValue({
      academicYearCode: null,
      orgUnits: null,
      personnelTotal: null,
      activeAssignments: null,
      staffing: null,
    });

    render(await DashboardPage());

    expect(screen.getByText(/به مجوز دسترسی نیاز است/)).toBeTruthy();
  });

  it("redirects to login without a session", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    await expect(DashboardPage()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(getDashboardStatsMock).not.toHaveBeenCalled();
  });
});
