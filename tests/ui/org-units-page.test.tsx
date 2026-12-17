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

const { redirectMock, getCurrentUserMock, listOrgUnitsMock } = vi.hoisted(
  () => ({
    redirectMock: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    }),
    getCurrentUserMock: vi.fn(),
    listOrgUnitsMock: vi.fn(),
  })
);

vi.mock("next/navigation", () => ({ redirect: redirectMock }));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/org-units/service", () => ({
  listOrgUnits: listOrgUnitsMock,
}));

import OrgUnitsPage from "@/app/(portal)/org-units/page";

const user = {
  id: "u1",
  username: "edu",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس آموزش",
  mustChangePassword: false,
  roleKeys: ["education_specialist"],
  permissions: ["org_units:view"],
};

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
  listOrgUnitsMock.mockReset();
});

afterEach(cleanup);

describe("OrgUnitsPage", () => {
  it("renders both the desktop table and the mobile cards", async () => {
    getCurrentUserMock.mockResolvedValue(user);
    listOrgUnitsMock.mockResolvedValue({
      items: [
        {
          id: "ou-1",
          unitCode: "123456",
          name: "دبستان شهید بهشتی",
          unitType: "school",
          educationLevel: "ابتدایی",
          studentCount: 120,
          isActive: true,
        },
        {
          id: "ou-2",
          unitCode: "ADM-01",
          name: "اداره آموزش و پرورش منطقه",
          unitType: "admin_unit",
          educationLevel: null,
          studentCount: 0,
          isActive: false,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });

    render(await OrgUnitsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByText("کد واحد")).toBeTruthy();
    expect(screen.getByText("۲ واحد ثبت‌شده")).toBeTruthy();
    // Each row appears once in the table and once in the mobile card stack;
    // the filter selects only show their chosen label, so no extra copies.
    expect(screen.getAllByText("دبستان شهید بهشتی")).toHaveLength(2);
    expect(screen.getAllByText("مدرسه")).toHaveLength(2);
    expect(screen.getAllByText("واحد اداری")).toHaveLength(2);
    expect(screen.getAllByText("فعال")).toHaveLength(2);
    expect(screen.getAllByText("غیرفعال")).toHaveLength(2);
    expect(screen.getByText("۱۲۰")).toBeTruthy();
  });

  it("passes parsed filters to the service and renders pagination", async () => {
    getCurrentUserMock.mockResolvedValue(user);
    listOrgUnitsMock.mockResolvedValue({
      items: [],
      total: 45,
      page: 2,
      pageSize: 20,
    });

    render(
      await OrgUnitsPage({
        searchParams: Promise.resolve({
          search: "ابتدایی",
          unitType: "school",
          page: "2",
        }),
      })
    );

    expect(listOrgUnitsMock).toHaveBeenCalledWith(user, {
      search: "ابتدایی",
      unitType: "school",
      page: 2,
      pageSize: 20,
    });
    expect(screen.getByText("صفحه ۲ از ۳")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /بعدی/ }).getAttribute("href")
    ).toContain("page=3");
    expect(screen.getByText("واحدی مطابق فیلترها پیدا نشد.")).toBeTruthy();
  });

  it("redirects users without org_units:view", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(
      OrgUnitsPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listOrgUnitsMock).not.toHaveBeenCalled();
  });
});
