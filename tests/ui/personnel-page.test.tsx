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
  listPersonnelMock,
  listTeachingDisciplinesMock,
  catalogOptionsMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listPersonnelMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  catalogOptionsMock: vi.fn(),
}));

const defaultCatalogOptions = {
  staff_category: [
    { value: "school_staff", label: "کادر مدرسه" },
    { value: "admin_staff", label: "کادر اداری" },
    { value: "both", label: "هر دو" },
  ],
};

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/personnel/personnel-service", () => ({
  listPersonnel: listPersonnelMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listTeachingDisciplines: listTeachingDisciplinesMock,
  listCatalogOptionsByCategories: catalogOptionsMock,
}));

import PersonnelPage from "@/app/(portal)/personnel/page";

const user = {
  id: "u1",
  username: "hr",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس نیروی انسانی",
  mustChangePassword: false,
  roleKeys: ["hr_specialist"],
  permissions: ["personnel:view"],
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
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
  listTeachingDisciplinesMock.mockResolvedValue([
    { id: "disc-1", name: "عربی" },
  ]);
  catalogOptionsMock.mockResolvedValue(defaultCatalogOptions);
});

afterEach(cleanup);

describe("PersonnelPage", () => {
  it("renders the desktop table and the mobile cards", async () => {
    listPersonnelMock.mockResolvedValue({
      items: [
        {
          id: "p-1",
          nationalCode: "0012345678",
          personnelCode: "100200",
          firstName: "جواد",
          lastName: "شیخ اعظمی",
          staffCategory: "school_staff",
          employmentStatus: "شاغل",
          mobile: "09211351330",
          defaultObligatedHours: "24.00",
        },
        {
          id: "p-2",
          nationalCode: "0087654321",
          personnelCode: null,
          firstName: "مریم",
          lastName: "احمدی",
          staffCategory: "admin_staff",
          employmentStatus: "شاغل",
          mobile: null,
          defaultObligatedHours: null,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });

    render(await PersonnelPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByText("کد ملی")).toBeTruthy();
    expect(screen.getByText("۲ پرونده ثبت‌شده")).toBeTruthy();
    // Each name appears once in the table and once in the mobile card stack.
    expect(screen.getAllByText("جواد شیخ اعظمی")).toHaveLength(2);
    expect(screen.getAllByText("مریم احمدی")).toHaveLength(2);
    // The filter select only shows its chosen label, so categories come from
    // the table and the mobile card.
    expect(screen.getAllByText("کادر مدرسه")).toHaveLength(2);
    expect(screen.getByText("۲۴ ساعت")).toBeTruthy();
    // A view-only user gets no entry link.
    expect(
      screen.queryByRole("link", { name: /ثبت پرسنل جدید/ })
    ).toBeNull();
  });

  it("shows edited staff category labels instead of hardcoded text", async () => {
    catalogOptionsMock.mockResolvedValue({
      staff_category: [
        { value: "school_staff", label: "همکاران آموزشی" },
        { value: "admin_staff", label: "کادر اداری" },
        { value: "both", label: "هر دو" },
      ],
    });
    listPersonnelMock.mockResolvedValue({
      items: [
        {
          id: "p-1",
          nationalCode: "0012345678",
          personnelCode: "100200",
          firstName: "جواد",
          lastName: "شیخ اعظمی",
          staffCategory: "school_staff",
          employmentStatus: "شاغل",
          mobile: "09211351330",
          defaultObligatedHours: "24.00",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    render(await PersonnelPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getAllByText("همکاران آموزشی")).toHaveLength(2);
    expect(screen.queryByText("کادر مدرسه")).toBeNull();
  });

  it("offers the entry link to a user who can edit personnel", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...user,
      permissions: ["personnel:view", "personnel:edit"],
    });
    listPersonnelMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });

    render(await PersonnelPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("link", { name: /ثبت پرسنل جدید/ }).getAttribute("href")
    ).toBe("/personnel/new");
  });

  it("passes parsed filters to the service and renders pagination", async () => {
    listPersonnelMock.mockResolvedValue({
      items: [],
      total: 30,
      page: 2,
      pageSize: 20,
    });

    render(
      await PersonnelPage({
        searchParams: Promise.resolve({
          search: "احمدی",
          staffCategory: "admin_staff",
          disciplineId: "disc-1",
          page: "2",
        }),
      })
    );

    expect(listPersonnelMock).toHaveBeenCalledWith(user, {
      search: "احمدی",
      staffCategory: "admin_staff",
      disciplineId: "disc-1",
      page: 2,
      pageSize: 20,
    });
    expect(screen.getByText(/صفحه ۲ از ۲/)).toBeTruthy();
    expect(screen.getByText(/نمایش ۲۱–۳۰ از ۳۰/)).toBeTruthy();
    // Page 1 is the bare URL, so the previous link keeps filters but drops page.
    expect(
      screen.getByRole("link", { name: /قبلی/ }).getAttribute("href")
    ).toContain("staffCategory=admin_staff");
    expect(screen.getByText("پرونده‌ای مطابق فیلترها پیدا نشد.")).toBeTruthy();
  });

  it("redirects users without personnel:view", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(
      PersonnelPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listPersonnelMock).not.toHaveBeenCalled();
  });
});
