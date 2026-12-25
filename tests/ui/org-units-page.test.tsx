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
  listOrgUnitsMock,
  listOrgUnitEducationLevelsMock,
  catalogOptionsMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listOrgUnitsMock: vi.fn(),
  listOrgUnitEducationLevelsMock: vi.fn(),
  catalogOptionsMock: vi.fn(),
}));

const defaultCatalogOptions = {
  unit_type: [
    { value: "school", label: "مدرسه" },
    { value: "admin_unit", label: "واحد اداری" },
  ],
  governance_type: [
    { value: "دولتی", label: "دولتی" },
    { value: "غیردولتی", label: "غیردولتی" },
  ],
  education_level: [{ value: "ابتدایی", label: "ابتدایی" }],
  annex_status: [
    { value: "مستقل", label: "مستقل" },
    { value: "ضمیمه", label: "ضمیمه" },
    { value: "ضمیمه دارد", label: "ضمیمه دارد" },
  ],
};

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listCatalogOptionsByCategories: catalogOptionsMock,
}));

vi.mock("@/modules/org-units/service", () => ({
  listOrgUnits: listOrgUnitsMock,
  listOrgUnitEducationLevels: listOrgUnitEducationLevelsMock,
}));

import OrgUnitsPage from "@/app/(portal)/org-units/page";

const viewerUser = {
  id: "u1",
  username: "edu",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس آموزش",
  mustChangePassword: false,
  roleKeys: ["executive"],
  permissions: ["org_units:view"],
};

const editorUser = {
  ...viewerUser,
  roleKeys: ["education_specialist"],
  permissions: ["org_units:view", "org_units:edit"],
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
  listOrgUnitEducationLevelsMock.mockReset();
  catalogOptionsMock.mockReset();
  catalogOptionsMock.mockResolvedValue(defaultCatalogOptions);
  listOrgUnitEducationLevelsMock.mockResolvedValue([
    "ابتدایی",
    "ابتدایی استثنایی",
    "متوسطه دوره اول",
  ]);
});

afterEach(cleanup);

describe("OrgUnitsPage", () => {
  it("defaults to active units and renders desktop table and mobile cards", async () => {
    getCurrentUserMock.mockResolvedValue(editorUser);
    listOrgUnitsMock.mockResolvedValue({
      items: [
        {
          id: "ou-1",
          unitCode: "123456",
          name: "دبستان شهید بهشتی",
          unitType: "school",
          unitSubtype: "مدرسه",
          educationLevel: "ابتدایی",
          governanceType: "دولتی",
          studentCount: 120,
          isActive: true,
        },
        {
          id: "ou-2",
          unitCode: "ADM-01",
          name: "مجتمع آموزشی نمونه",
          unitType: "admin_unit",
          unitSubtype: "مجتمع آموزشی",
          educationLevel: null,
          governanceType: "غیردولتی",
          studentCount: 0,
          isActive: false,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });

    render(await OrgUnitsPage({ searchParams: Promise.resolve({}) }));

    expect(listOrgUnitsMock).toHaveBeenCalledWith(editorUser, {
      search: undefined,
      unitType: undefined,
      educationLevel: undefined,
      governanceType: undefined,
      isActive: true,
      page: 1,
      pageSize: 20,
    });
    expect(screen.getByText("کد واحد")).toBeTruthy();
    expect(screen.getByText("۲ واحد فعال")).toBeTruthy();
    expect(screen.getByRole("link", { name: /ثبت واحد جدید/ }).getAttribute("href")).toBe(
      "/org-units/new"
    );
    expect(screen.getByRole("link", { name: /ورود گروهی/ }).getAttribute("href")).toBe(
      "/org-units/import"
    );
    expect(screen.getAllByText("دبستان شهید بهشتی")).toHaveLength(2);
    expect(screen.getAllByText("مدرسه")).toHaveLength(2);
    expect(screen.getAllByText("واحد اداری")).toHaveLength(2);
    expect(screen.getByText("مجتمع آموزشی")).toBeTruthy();
    expect(screen.getByText("۱۲۰")).toBeTruthy();
  });

  it("shows edited catalog labels on unit type badges instead of hardcoded text", async () => {
    getCurrentUserMock.mockResolvedValue(editorUser);
    catalogOptionsMock.mockResolvedValue({
      ...defaultCatalogOptions,
      unit_type: [
        { value: "school", label: "مدرسه ویژه" },
        { value: "admin_unit", label: "ستاد اداری" },
      ],
    });
    listOrgUnitsMock.mockResolvedValue({
      items: [
        {
          id: "ou-1",
          unitCode: "123456",
          name: "دبستان شهید بهشتی",
          unitType: "school",
          educationLevel: "ابتدایی",
          governanceType: "دولتی",
          studentCount: 120,
          isActive: true,
        },
        {
          id: "ou-2",
          unitCode: "ADM-01",
          name: "مجتمع آموزشی نمونه",
          unitType: "admin_unit",
          educationLevel: "ابتدایی",
          governanceType: "دولتی",
          studentCount: 30,
          isActive: true,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });

    render(await OrgUnitsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getAllByText("مدرسه ویژه")).toHaveLength(2);
    expect(screen.getAllByText("ستاد اداری")).toHaveLength(2);
    expect(screen.queryByText("مدرسه")).toBeNull();
    expect(screen.queryByText("واحد اداری")).toBeNull();
  });

  it("hides the create button for view-only users", async () => {
    getCurrentUserMock.mockResolvedValue(viewerUser);
    listOrgUnitsMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });

    render(await OrgUnitsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.queryByRole("link", { name: /ثبت واحد جدید/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /ورود گروهی/ })).toBeNull();
  });

  it("passes all parsed filters to the service and preserves them in pagination", async () => {
    getCurrentUserMock.mockResolvedValue(viewerUser);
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
          status: "all",
          educationLevel: "ابتدایی",
          governanceType: "دولتی",
          page: "2",
        }),
      })
    );

    expect(listOrgUnitsMock).toHaveBeenCalledWith(viewerUser, {
      search: "ابتدایی",
      unitType: "school",
      educationLevel: "ابتدایی",
      governanceType: "دولتی",
      isActive: undefined,
      page: 2,
      pageSize: 20,
    });
    expect(screen.getByText("۴۵ واحد مطابق فیلتر")).toBeTruthy();
    expect(screen.getByText(/صفحه ۲ از ۳/)).toBeTruthy();
    expect(screen.getByText(/نمایش ۲۱–۴۰ از ۴۵/)).toBeTruthy();
    const nextHref =
      screen.getByRole("link", { name: /بعدی/ }).getAttribute("href") ?? "";
    expect(nextHref).toContain("page=3");
    expect(nextHref).toContain("status=all");
    expect(nextHref).toContain("governanceType=");
    expect(screen.getByText("واحدی مطابق فیلترها پیدا نشد.")).toBeTruthy();
  });

  it("redirects users without org_units:view", async () => {
    getCurrentUserMock.mockResolvedValue({ ...viewerUser, permissions: [] });

    await expect(
      OrgUnitsPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listOrgUnitsMock).not.toHaveBeenCalled();
  });
});
