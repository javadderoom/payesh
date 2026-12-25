// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  createOrgUnitMock,
  updateOrgUnitMock,
  softDeleteOrgUnitMock,
  restoreOrgUnitMock,
  listOrgUnitOptionsMock,
  revalidatePathMock,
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
  createOrgUnitMock: vi.fn(),
  updateOrgUnitMock: vi.fn(),
  softDeleteOrgUnitMock: vi.fn(),
  restoreOrgUnitMock: vi.fn(),
  listOrgUnitOptionsMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: toastError },
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listCatalogOptionsByCategories: async () => ({
    unit_type: [
      { value: "school", label: "مدرسه" },
      { value: "admin_unit", label: "واحد اداری" },
    ],
    unit_subtype: [{ value: "مدرسه", label: "مدرسه" }],
    education_level: [{ value: "ابتدایی", label: "ابتدایی" }],
    modality: [{ value: "عادی", label: "عادی" }],
    sub_modality: [],
    governance_type: [
      { value: "دولتی", label: "دولتی" },
      { value: "غیردولتی", label: "غیردولتی" },
    ],
    gender_type: [{ value: "پسرانه", label: "پسرانه" }],
    shift_type: [{ value: "اول", label: "اول" }],
    sub_shift_type: [{ value: "ثابت صبح", label: "ثابت صبح" }],
    location_type: [{ value: "داخلی-شهری", label: "داخلی-شهری" }],
    annex_status: [{ value: "مستقل", label: "مستقل" }],
    complex_type: [{ value: "غیر مجتمع", label: "غیر مجتمع" }],
    activity_status: [
      { value: "فعال", label: "فعال" },
      { value: "غیرفعال", label: "غیرفعال" },
    ],
  }),
}));

vi.mock("@/modules/org-units/service", () => ({
  getOrgUnitDetail: getOrgUnitDetailMock,
  createOrgUnit: createOrgUnitMock,
  updateOrgUnit: updateOrgUnitMock,
  softDeleteOrgUnit: softDeleteOrgUnitMock,
  restoreOrgUnit: restoreOrgUnitMock,
  listOrgUnitOptions: listOrgUnitOptionsMock,
}));

import NewOrgUnitPage from "@/app/(portal)/org-units/new/page";
import EditOrgUnitPage from "@/app/(portal)/org-units/[id]/edit/page";
import {
  createOrgUnitAction,
  updateOrgUnitAction,
} from "@/app/(portal)/org-units/actions";
import { ConflictError } from "@/core/rbac/permissions";

const editorUser = {
  id: "u1",
  username: "edu",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس آموزش",
  mustChangePassword: false,
  roleKeys: ["education_specialist"],
  permissions: ["org_units:view", "org_units:edit"],
};

const sampleUnit = {
  id: "ou-1",
  unitCode: "28000503",
  parentUnitCode: "1286",
  name: "شهید عباسعلی ناطق نوری چمستان",
  unitType: "school" as const,
  unitSubtype: "مدرسه",
  province: "مازندران",
  district: "چمستان",
  educationLevel: "ابتدایی",
  modality: "عادی",
  genderType: "پسرانه",
  shiftType: "اول",
  subShiftType: "ثابت صبح",
  locationType: "داخلی-شهری",
  annexStatus: "ضمیمه دارد",
  governanceType: "دولتی",
  schoolGrade: 0,
  complexType: "غیر مجتمع",
  activityStatus: "فعال",
  isActive: true,
  postalCode: "4641112345",
  phone: "01144662211",
  address: "چمستان، خیابان اصلی",
  studentCountTotal: 321,
  studentCount: 321,
  dormStudentCount: 0,
  inclusiveStudentCount: 0,
  labCount: 0,
  workshopCount: 0,
  siteComputerCount: 0,
  kitchenCount: 0,
  diningHallCount: 0,
  janitorRoomCount: 0,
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
  getCurrentUserMock.mockResolvedValue(editorUser);
  getOrgUnitDetailMock.mockResolvedValue(sampleUnit);
  createOrgUnitMock.mockResolvedValue({ id: "ou-new" });
  updateOrgUnitMock.mockResolvedValue({ id: "ou-1" });
  listOrgUnitOptionsMock.mockResolvedValue([
    { id: "ou-parent", name: "دبستان مادر", unitCode: "96000001", isActive: true },
  ]);
});

afterEach(cleanup);

describe("OrgUnit create/edit pages and form", () => {
  it("renders NewOrgUnitPage with LTR code, phone and postal fields", async () => {
    render(await NewOrgUnitPage());

    expect(screen.getByText("ثبت واحد سازمانی جدید")).toBeTruthy();
    expect(screen.getByRole("button", { name: "ثبت واحد" })).toBeTruthy();

    for (const name of ["unitCode", "parentUnitCode", "phone", "postalCode"]) {
      const input = document.querySelector(`input[name="${name}"]`);
      expect(input?.getAttribute("dir")).toBe("ltr");
    }
  });

  it("disables native HTML validation and shows Persian inline field errors", async () => {
    render(await NewOrgUnitPage());

    const form = document.querySelector("form")!;
    expect(form.hasAttribute("novalidate")).toBe(true);

    fireEvent.submit(form);

    expect(await screen.findByText("نام واحد سازمانی الزامی است.")).toBeTruthy();
    expect(screen.getByText("کد رسمی واحد برای مدارس الزامی است.")).toBeTruthy();
    expect(
      document.querySelector('input[name="name"]')?.getAttribute("aria-invalid")
    ).toBe("true");
    expect(createOrgUnitMock).not.toHaveBeenCalled();
  });

  it("redirects users without org_units:edit from NewOrgUnitPage", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...editorUser,
      permissions: ["org_units:view"],
    });

    await expect(NewOrgUnitPage()).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("prefills EditOrgUnitPage with existing unit fields", async () => {
    render(
      await EditOrgUnitPage({ params: Promise.resolve({ id: "ou-1" }) })
    );

    expect(screen.getByText("ویرایش واحد سازمانی")).toBeTruthy();
    expect(
      (document.querySelector('input[name="unitCode"]') as HTMLInputElement).value
    ).toBe("28000503");
    expect(
      (document.querySelector('input[name="name"]') as HTMLInputElement).value
    ).toBe("شهید عباسعلی ناطق نوری چمستان");
    expect(
      (document.querySelector('input[name="parentUnitCode"]') as HTMLInputElement)
        .value
    ).toBe("1286");
    expect(screen.getByRole("button", { name: "ذخیره تغییرات" })).toBeTruthy();
  });

  it("creates an org unit via createOrgUnitAction and redirects to detail", async () => {
    const data = new FormData();
    data.set("unitCode", "28009999");
    data.set("name", "مدرسه جدید");
    data.set("unitType", "school");
    data.set("governanceType", "دولتی");
    data.set("isActive", "true");

    await expect(createOrgUnitAction({ ok: false }, data)).rejects.toThrow(
      "NEXT_REDIRECT:/org-units/ou-new"
    );
    expect(createOrgUnitMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        unitCode: "28009999",
        name: "مدرسه جدید",
        unitType: "school",
        governanceType: "دولتی",
        isActive: true,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/org-units");
  });

  it("returns Persian error when createOrgUnit throws ConflictError", async () => {
    createOrgUnitMock.mockRejectedValue(
      new ConflictError("واحد سازمانی فعالی با این کد از قبل وجود دارد.")
    );
    const data = new FormData();
    data.set("unitCode", "28000503");
    data.set("name", "تکراری");
    data.set("unitType", "school");

    const result = await createOrgUnitAction({ ok: false }, data);

    expect(result).toEqual({
      ok: false,
      error: "واحد سازمانی فعالی با این کد از قبل وجود دارد.",
    });
  });

  it("updates an org unit via updateOrgUnitAction and redirects back", async () => {
    const data = new FormData();
    data.set("id", "ou-1");
    data.set("unitCode", "28000503");
    data.set("name", "نام ویرایش‌شده");
    data.set("unitType", "school");
    data.set("isActive", "false");

    await expect(updateOrgUnitAction({ ok: false }, data)).rejects.toThrow(
      "NEXT_REDIRECT:/org-units/ou-1"
    );
    expect(updateOrgUnitMock).toHaveBeenCalledWith(
      editorUser,
      "ou-1",
      expect.objectContaining({
        name: "نام ویرایش‌شده",
        isActive: false,
        activityStatus: undefined,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/org-units/ou-1");
  });

  it("renders activityStatus, parentSchoolId, and save-and-new on create form", async () => {
    render(await NewOrgUnitPage());

    expect(document.querySelector('input[name="activityStatus"]')).toBeTruthy();
    expect(document.querySelector('input[name="parentSchoolId"]')).toBeTruthy();
    expect(screen.getByRole("button", { name: "ثبت و افزودن بعدی" })).toBeTruthy();
  });
});
