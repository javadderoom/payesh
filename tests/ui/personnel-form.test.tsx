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
  revalidatePathMock,
  getCurrentUserMock,
  createPersonnelMock,
  updatePersonnelMock,
  getPersonnelDetailMock,
  listPositionsMock,
  listTeachingDisciplinesMock,
  toastError,
  toastSuccess,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  revalidatePathMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  createPersonnelMock: vi.fn(),
  updatePersonnelMock: vi.fn(),
  getPersonnelDetailMock: vi.fn(),
  listPositionsMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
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
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/personnel/personnel-service", () => ({
  createPersonnel: createPersonnelMock,
  updatePersonnel: updatePersonnelMock,
  getPersonnelDetail: getPersonnelDetailMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listPositions: listPositionsMock,
  listTeachingDisciplines: listTeachingDisciplinesMock,
  listCatalogOptionsByCategories: async () => ({
    staff_category: [
      { value: "school_staff", label: "کادر مدرسه" },
      { value: "admin_staff", label: "کادر اداری" },
      { value: "both", label: "هر دو" },
    ],
    person_gender: [
      { value: "مرد", label: "مرد" },
      { value: "زن", label: "زن" },
    ],
    employment_status: [{ value: "شاغل", label: "شاغل" }],
    employment_type: [{ value: "رسمی", label: "رسمی" }],
    degree: [{ value: "کارشناسی", label: "کارشناسی" }],
    current_status: [],
    employment_state: [],
    payroll_status: [],
    occupational_category: [],
    job_family: [],
    post_title: [],
  }),
}));

import NewPersonnelPage from "@/app/(portal)/personnel/new/page";
import EditPersonnelPage from "@/app/(portal)/personnel/[id]/edit/page";
import {
  createPersonnelAction,
  updatePersonnelAction,
} from "@/app/(portal)/personnel/actions";

const PERSON_ID = "44444444-4444-4444-8444-444444444444";
const POSITION_ID = "11111111-1111-4111-8111-111111111111";
const DISCIPLINE_ID = "33333333-3333-4333-8333-333333333333";

const editorUser = {
  id: "u1",
  username: "hr",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس نیروی انسانی",
  mustChangePassword: false,
  roleKeys: ["hr_specialist"],
  permissions: ["personnel:view", "personnel:edit"],
};

const person = {
  id: PERSON_ID,
  nationalCode: "6250035990",
  personnelCode: "100200",
  firstName: "جواد",
  lastName: "شیخ اعظمی",
  fatherName: "علی",
  gender: "مرد",
  birthDate: new Date("1981-03-21T00:00:00Z"),
  mobile: "09211351330",
  phone: null,
  staffCategory: "school_staff",
  employmentType: "رسمی",
  employmentStatus: "شاغل",
  currentStatus: null,
  employmentState: null,
  payrollStatus: null,
  degree: "کارشناسی",
  studyField: "مهندسی نرم‌افزار",
  occupationalCategory: null,
  primaryJobFamily: null,
  currentJobFamily: null,
  teachingJobFamily: null,
  primaryPostTitle: "دبیر",
  educationalPostTitle: null,
  primaryPositionId: POSITION_ID,
  primaryDisciplineId: DISCIPLINE_ID,
  currentDisciplineId: DISCIPLINE_ID,
  defaultObligatedHours: "24.00",
  serviceYears: 18,
  serviceMonths: 4,
  serviceDays: 10,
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
  getCurrentUserMock.mockResolvedValue(editorUser);
  listPositionsMock.mockResolvedValue([{ id: POSITION_ID, title: "دبیر" }]);
  listTeachingDisciplinesMock.mockResolvedValue([
    { id: DISCIPLINE_ID, name: "عربی" },
  ]);
  createPersonnelMock.mockResolvedValue({ id: "p-new" });
  updatePersonnelMock.mockResolvedValue({ id: PERSON_ID });
  getPersonnelDetailMock.mockResolvedValue(person);
});

afterEach(cleanup);

describe("Personnel entry form", () => {
  it("renders the create page with the identity fields and catalog selects", async () => {
    render(await NewPersonnelPage());

    expect(screen.getByText("ثبت پرسنل جدید")).toBeTruthy();
    expect(screen.getByLabelText("نام")).toBeTruthy();
    expect(screen.getByLabelText("نام خانوادگی")).toBeTruthy();
    expect(screen.getByLabelText("کد ملی")).toBeTruthy();
    const birthDateInput = screen.getByLabelText("تاریخ تولد (شمسی)");
    expect(birthDateInput).toBeTruthy();
    expect(birthDateInput.getAttribute("dir")).toBe("ltr");
    expect(birthDateInput.getAttribute("placeholder")).toBe("1405/01/01");
    expect(screen.getByRole("combobox", { name: "نوع کادر" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "سمت پایه" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ثبت پرسنل" })).toBeTruthy();
  });

  it("disables native HTML validation and shows Persian inline field errors", async () => {
    render(await NewPersonnelPage());

    const form = document.querySelector("form")!;
    expect(form.hasAttribute("novalidate")).toBe(true);

    fireEvent.change(screen.getByLabelText("کد ملی"), {
      target: { value: "12345" },
    });
    fireEvent.change(screen.getByLabelText("شماره همراه"), {
      target: { value: "0812" },
    });
    fireEvent.submit(form);

    expect(await screen.findByText("نام الزامی است.")).toBeTruthy();
    expect(screen.getByText("نام خانوادگی الزامی است.")).toBeTruthy();
    expect(
      screen.getByText("کد ملی معتبر نیست؛ ۱۰ رقم صحیح وارد کنید.")
    ).toBeTruthy();
    expect(
      screen.getByText("شماره همراه معتبر نیست؛ نمونه درست: 09121234567")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("کد ملی").getAttribute("aria-invalid")
    ).toBe("true");
    expect(createPersonnelMock).not.toHaveBeenCalled();
  });

  it("validates email and postal code inline and offers save-and-new", async () => {
    render(await NewPersonnelPage());

    expect(screen.getByRole("button", { name: "ثبت و افزودن بعدی" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("ایمیل"), {
      target: { value: "not-an-email" },
    });
    fireEvent.change(screen.getByLabelText("کد پستی"), {
      target: { value: "123" },
    });
    fireEvent.submit(document.querySelector("form")!);

    expect(await screen.findByText("نشانی ایمیل معتبر نیست.")).toBeTruthy();
    expect(screen.getByText("کد پستی باید دقیقاً ۱۰ رقم باشد.")).toBeTruthy();
    expect(createPersonnelMock).not.toHaveBeenCalled();
  });

  it("saves a new person and redirects to the profile", async () => {
    const data = new FormData();
    data.set("firstName", "علی");
    data.set("lastName", "رضایی");
    data.set("nationalCode", "0012345679");
    data.set("staffCategory", "school_staff");
    data.set("employmentStatus", "شاغل");
    data.set("birthDate", "1360/01/01");
    data.set("serviceYears", "12");
    data.set("primaryPositionId", POSITION_ID);

    await expect(
      createPersonnelAction({ ok: false }, data)
    ).rejects.toThrow("NEXT_REDIRECT:/personnel/p-new");

    expect(createPersonnelMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        firstName: "علی",
        lastName: "رضایی",
        nationalCode: "0012345679",
        staffCategory: "school_staff",
        birthDate: expect.any(Date),
        serviceYears: 12,
        serviceMonths: null,
        primaryPositionId: POSITION_ID,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/personnel");
  });

  it("refuses an invalid Jalali birth date before saving", async () => {
    const data = new FormData();
    data.set("firstName", "علی");
    data.set("lastName", "رضایی");
    data.set("nationalCode", "0012345679");
    data.set("birthDate", "1405/13/40");

    const result = await createPersonnelAction({ ok: false }, data);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("تاریخ تولد");
    expect(createPersonnelMock).not.toHaveBeenCalled();
  });

  it("prefills the edit page from the profile", async () => {
    render(
      await EditPersonnelPage({
        params: Promise.resolve({ id: PERSON_ID }),
      })
    );

    expect(screen.getByText("ویرایش مشخصات")).toBeTruthy();
    expect((screen.getByLabelText("نام") as HTMLInputElement).value).toBe("جواد");
    expect(
      (screen.getByLabelText("کد ملی") as HTMLInputElement).value
    ).toBe("6250035990");
    expect(
      screen.getByRole("combobox", { name: "سمت پایه" }).textContent
    ).toContain("دبیر");
    expect(screen.getByRole("button", { name: "ذخیره تغییرات" })).toBeTruthy();
  });

  it("updates through the action and returns to the profile", async () => {
    const data = new FormData();
    data.set("personnelId", PERSON_ID);
    data.set("firstName", "جواد");
    data.set("lastName", "شیخ‌اعظمی");
    data.set("nationalCode", "6250035990");
    data.set("employmentStatus", "شاغل");

    await expect(
      updatePersonnelAction({ ok: false }, data)
    ).rejects.toThrow(`NEXT_REDIRECT:/personnel/${PERSON_ID}`);

    expect(updatePersonnelMock).toHaveBeenCalledWith(
      editorUser,
      PERSON_ID,
      expect.objectContaining({
        firstName: "جواد",
        lastName: "شیخ‌اعظمی",
        nationalCode: "6250035990",
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith(`/personnel/${PERSON_ID}`);
  });
});
