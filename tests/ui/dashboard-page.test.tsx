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

const {
  redirectMock,
  getCurrentUserMock,
  getDashboardStatsMock,
  catalogOptionsMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  getDashboardStatsMock: vi.fn(),
  catalogOptionsMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/reporting/dashboard-stats", () => ({
  getDashboardStats: getDashboardStatsMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listCatalogOptionsByCategories: catalogOptionsMock,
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
  catalogOptionsMock.mockReset();
  catalogOptionsMock.mockResolvedValue({
    unit_type: [
      { value: "school", label: "مدرسه" },
      { value: "admin_unit", label: "واحد اداری" },
    ],
  });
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
    assignedHours: 116,
    shortageHours: 24,
    surplusHours: 20,
    netHours: -4,
    schools: {
      requiredHours: 120,
      assignedHours: 96,
      shortageHours: 24,
      surplusHours: 0,
      netHours: -24,
    },
    adminUnits: {
      requiredHours: 0,
      assignedHours: 20,
      shortageHours: 0,
      surplusHours: 20,
      netHours: 20,
    },
  },
};

describe("DashboardPage", () => {
  it("shows KPI cards and separates school balance from administrative units", async () => {
    getDashboardStatsMock.mockResolvedValue(fullStats);

    render(await DashboardPage());

    expect(screen.getByText("واحدهای سازمانی")).toBeTruthy();
    expect(screen.getByText("۷")).toBeTruthy();
    expect(screen.getByText("۵ مدرسه و ۲ واحد اداری")).toBeTruthy();
    expect(screen.getByText("۲۵")).toBeTruthy();
    expect(screen.getByText("۴۰")).toBeTruthy();
    expect(screen.getByText("کسری ساعتی مدارس")).toBeTruthy();
    expect(screen.getByText(/۲۴ ساعت کسری در مدارس/)).toBeTruthy();
    expect(screen.getByText("مدارس")).toBeTruthy();
    expect(screen.getByText("واحدهای اداری، متعهدین خدمت و مأمورین")).toBeTruthy();
    expect(screen.getAllByText("۲۰ ساعت").length).toBeGreaterThan(0);
    expect(screen.getByText("−۴ ساعت")).toBeTruthy();
    expect(screen.getByText("1405-1406")).toBeTruthy();
  });

  it("uses edited catalog labels in the org-units KPI hint", async () => {
    getDashboardStatsMock.mockResolvedValue(fullStats);
    catalogOptionsMock.mockResolvedValue({
      unit_type: [
        { value: "school", label: "مدرسه ویژه" },
        { value: "admin_unit", label: "ستاد اداری" },
      ],
    });

    render(await DashboardPage());

    expect(screen.getByText("۵ مدرسه ویژه و ۲ ستاد اداری")).toBeTruthy();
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
