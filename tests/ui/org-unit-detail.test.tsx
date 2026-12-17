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
  notFoundMock,
  getCurrentUserMock,
  getOrgUnitDetailMock,
  listUnitStaffingNeedsMock,
  upsertUnitStaffingNeedMock,
  softDeleteUnitStaffingNeedMock,
  listAcademicYearsMock,
  listTeachingDisciplinesMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  getCurrentUserMock: vi.fn(),
  getOrgUnitDetailMock: vi.fn(),
  listUnitStaffingNeedsMock: vi.fn(),
  upsertUnitStaffingNeedMock: vi.fn(),
  softDeleteUnitStaffingNeedMock: vi.fn(),
  listAcademicYearsMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/org-units/service", () => ({
  getOrgUnitDetail: getOrgUnitDetailMock,
  listUnitStaffingNeeds: listUnitStaffingNeedsMock,
  upsertUnitStaffingNeed: upsertUnitStaffingNeedMock,
  softDeleteUnitStaffingNeed: softDeleteUnitStaffingNeedMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listAcademicYearsMock,
  listTeachingDisciplines: listTeachingDisciplinesMock,
}));

import OrgUnitDetailPage from "@/app/(portal)/org-units/[id]/page";
import { saveNeedAction } from "@/app/(portal)/org-units/[id]/actions";
import { NotFoundError } from "@/core/rbac/permissions";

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

const unit = {
  id: "ou-1",
  unitCode: "123456",
  name: "دبستان شهید بهشتی",
  unitType: "school",
  educationLevel: "ابتدایی",
  province: "تهران",
  district: "منطقه ۵",
  phone: "02112345678",
  address: "خیابان اصلی",
  studentCount: 120,
  isActive: true,
  createdAt: new Date("2026-09-01T00:00:00Z"),
  updatedAt: new Date("2026-09-02T00:00:00Z"),
  createdByName: "جواد شیخ اعظمی",
  updatedByName: "کارشناس آموزش",
};

const needs = [
  {
    id: "need-1",
    roleType: "teacher",
    positionTitle: null,
    disciplineName: "عربی",
    requiredHours: "24.00",
    requiredHeadcount: 1,
    notes: null,
    teachingDisciplineId: "disc-1",
  },
];

const years = [
  { id: "year-1", code: "1405-1406", title: "سال تحصیلی", isCurrent: true },
];
const disciplines = [{ id: "disc-1", name: "عربی" }];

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
  getOrgUnitDetailMock.mockResolvedValue(unit);
  listUnitStaffingNeedsMock.mockResolvedValue(needs);
  listAcademicYearsMock.mockResolvedValue(years);
  listTeachingDisciplinesMock.mockResolvedValue(disciplines);
  upsertUnitStaffingNeedMock.mockResolvedValue({ id: "need-2" });
});

afterEach(cleanup);

function renderPage(searchParams: Record<string, string> = {}) {
  return OrgUnitDetailPage({
    params: Promise.resolve({ id: "ou-1" }),
    searchParams: Promise.resolve(searchParams),
  });
}

describe("OrgUnitDetailPage", () => {
  it("shows unit metadata, provenance, needs and the add form", async () => {
    render(await renderPage());

    expect(screen.getByText("دبستان شهید بهشتی")).toBeTruthy();
    expect(screen.getByText("123456")).toBeTruthy();
    expect(screen.getByText(/جواد شیخ اعظمی/)).toBeTruthy();
    expect(screen.getByText(/کارشناس آموزش/)).toBeTruthy();
    expect(screen.getByText("تهران / منطقه ۵")).toBeTruthy();
    expect(screen.getByText("افزودن نیاز ساعتی")).toBeTruthy();
    // One exact-match node: the table cell. The select shows only its chosen
    // label, and the mobile card renders "رشته: عربی", a longer text node.
    expect(screen.getAllByText("عربی")).toHaveLength(1);
    expect(screen.getAllByText("۲۴ ساعت")).toHaveLength(2);
  });

  it("switches the form to edit mode for ?edit=<needId>", async () => {
    render(await renderPage({ edit: "need-1" }));

    expect(screen.getByText("ویرایش نیاز ساعتی")).toBeTruthy();
    const roleInput = document.querySelector(
      'input[name="roleType"]'
    ) as HTMLInputElement;
    expect(roleInput.value).toBe("teacher");
    const hoursInput = document.querySelector(
      'input[name="requiredHours"]'
    ) as HTMLInputElement;
    expect(hoursInput.value).toBe("24");
    expect(screen.getByText("ذخیره تغییرات")).toBeTruthy();
  });

  it("shows the empty state when the unit has no needs", async () => {
    listUnitStaffingNeedsMock.mockResolvedValue([]);

    render(await renderPage());

    expect(
      screen.getByText("برای این واحد هنوز نیاز ساعتی ثبت نشده است.")
    ).toBeTruthy();
  });

  it("validates and saves a staffing need through the server action", async () => {
    const unitId = "11111111-1111-4111-8111-111111111111";
    const yearId = "22222222-2222-4222-8222-222222222222";
    const disciplineId = "33333333-3333-4333-8333-333333333333";
    const data = new FormData();
    data.set("orgUnitId", unitId);
    data.set("academicYearId", yearId);
    data.set("roleType", "teacher");
    data.set("teachingDisciplineId", disciplineId);
    data.set("requiredHours", "12");
    data.set("requiredHeadcount", "1");
    data.set("notes", "نیاز آزمون");

    const result = await saveNeedAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(upsertUnitStaffingNeedMock).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        academicYearId: yearId,
        orgUnitId: unitId,
        roleType: "teacher",
        requiredHours: 12,
        requiredHeadcount: 1,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith(`/org-units/${unitId}`);
  });

  it("rejects an empty required-hours value before touching the service", async () => {
    const data = new FormData();
    data.set("orgUnitId", "11111111-1111-4111-8111-111111111111");
    data.set("academicYearId", "22222222-2222-4222-8222-222222222222");
    data.set("roleType", "teacher");
    data.set("requiredHours", "");

    const result = await saveNeedAction({ ok: false }, data);

    expect(result.ok).toBe(false);
    expect(result.error).toBe("ساعت مورد نیاز الزامی است.");
    expect(upsertUnitStaffingNeedMock).not.toHaveBeenCalled();
  });

  it("renders the not-found page when the unit is missing", async () => {
    getOrgUnitDetailMock.mockRejectedValue(
      new NotFoundError("واحد سازمانی یافت نشد.")
    );

    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
