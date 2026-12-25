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
  notFoundMock,
  getCurrentUserMock,
  getPersonnelDetailMock,
  softDeletePersonnelMock,
  createAssignmentMock,
  updateAssignmentMock,
  softDeleteAssignmentMock,
  upsertYearlyMock,
  listAcademicYearsMock,
  listPositionsMock,
  listTeachingDisciplinesMock,
  listOrgUnitOptionsMock,
  catalogOptionsMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  getCurrentUserMock: vi.fn(),
  getPersonnelDetailMock: vi.fn(),
  softDeletePersonnelMock: vi.fn(),
  createAssignmentMock: vi.fn(),
  updateAssignmentMock: vi.fn(),
  softDeleteAssignmentMock: vi.fn(),
  upsertYearlyMock: vi.fn(),
  listAcademicYearsMock: vi.fn(),
  listPositionsMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  listOrgUnitOptionsMock: vi.fn(),
  catalogOptionsMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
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
  getPersonnelDetail: getPersonnelDetailMock,
  softDeletePersonnel: softDeletePersonnelMock,
}));

vi.mock("@/modules/personnel/assignment-service", () => ({
  createAssignment: createAssignmentMock,
  updateAssignment: updateAssignmentMock,
  softDeleteAssignment: softDeleteAssignmentMock,
}));

vi.mock("@/modules/personnel/yearly-profile-service", () => ({
  upsertPersonnelYearlyProfile: upsertYearlyMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listAcademicYearsMock,
  listPositions: listPositionsMock,
  listTeachingDisciplines: listTeachingDisciplinesMock,
  listCatalogOptionsByCategories: catalogOptionsMock,
}));

vi.mock("@/modules/org-units/service", () => ({
  listOrgUnitOptions: listOrgUnitOptionsMock,
}));

import PersonnelDetailPage from "@/app/(portal)/personnel/[id]/page";
import {
  saveAssignmentsAction,
  saveYearlyProfileAction,
  updateAssignmentAction,
} from "@/app/(portal)/personnel/[id]/actions";
import { NotFoundError } from "@/core/rbac/permissions";

const UNIT_ID = "11111111-1111-4111-8111-111111111111";
const YEAR_ID = "22222222-2222-4222-8222-222222222222";
const DISCIPLINE_ID = "33333333-3333-4333-8333-333333333333";
const PERSON_ID = "44444444-4444-4444-8444-444444444444";

const editorUser = {
  id: "u1",
  username: "hr",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس نیروی انسانی",
  mustChangePassword: false,
  roleKeys: ["hr_specialist"],
  permissions: ["personnel:view", "personnel:edit", "org_units:view"],
};

const partnerUser = {
  ...editorUser,
  id: "u2",
  username: "partner",
  roleKeys: ["partner_viewer"],
  permissions: ["personnel:view"],
};

const person = {
  id: PERSON_ID,
  firstName: "جواد",
  lastName: "شیخ اعظمی",
  nationalCode: "6250035990",
  personnelCode: "100200",
  fatherName: "علی",
  gender: "مرد",
  birthDate: new Date("1981-03-21T00:00:00Z"),
  mobile: "09211351330",
  phone: "01144661234",
  serviceYears: 18,
  serviceMonths: 4,
  serviceDays: 10,
  employmentType: "رسمی",
  degree: "کارشناسی",
  studyField: "مهندسی نرم‌افزار",
  primaryPositionTitle: "دبیر",
  defaultObligatedHours: "24.00",
  primaryDisciplineName: "عربی",
  currentDisciplineName: "عربی",
  qualifiedDisciplines: [{ id: DISCIPLINE_ID, name: "عربی" }],
  yearlyProfiles: [
    {
      id: "yp-1",
      academicYearId: YEAR_ID,
      academicYearCode: "1405-1406",
      academicYearTitle: "سال تحصیلی ۱۴۰۵-۱۴۰۶",
      obligatedHoursTarget: "18.00",
      reductionReason: "کاهش به دلیل پست ستادی",
      notes: null,
    },
  ],
  assignments: [
    {
      id: "as-1",
      academicYearId: YEAR_ID,
      academicYearCode: "1405-1406",
      orgUnitId: UNIT_ID,
      orgUnitCode: "123456",
      orgUnitName: "دبستان شهید بهشتی",
      roleType: "teacher",
      positionId: null,
      positionTitle: null,
      teachingDisciplineId: DISCIPLINE_ID,
      disciplineName: "عربی",
      decreeNumber: null,
      obligatedHours: "12.00",
      nonObligatedHours: "2.00",
      status: "active",
      startDate: null,
      endDate: null,
      notes: null,
      updatedAt: new Date("2026-09-02T00:00:00Z"),
    },
  ],
  staffCategory: "school_staff",
  employmentStatus: "شاغل",
  createdAt: new Date("2026-09-01T00:00:00Z"),
  updatedAt: new Date("2026-09-02T00:00:00Z"),
  createdByName: "جواد شیخ اعظمی",
  updatedByName: "کارشناس نیروی انسانی",
};

const years = [
  { id: YEAR_ID, code: "1405-1406", title: "سال تحصیلی ۱۴۰۵-۱۴۰۶", isCurrent: true },
];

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
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(editorUser);
  getPersonnelDetailMock.mockResolvedValue(person);
  listAcademicYearsMock.mockResolvedValue(years);
  listPositionsMock.mockResolvedValue([
    { id: "pos-1", title: "مدیر مدرسه" },
  ]);
  listTeachingDisciplinesMock.mockResolvedValue([
    { id: DISCIPLINE_ID, name: "عربی" },
  ]);
  listOrgUnitOptionsMock.mockResolvedValue([
    { id: UNIT_ID, name: "دبستان شهید بهشتی", unitCode: "123456", isActive: true },
  ]);
  catalogOptionsMock.mockResolvedValue({
    staff_category: [
      { value: "school_staff", label: "کادر مدرسه" },
      { value: "admin_staff", label: "کادر اداری" },
      { value: "both", label: "هر دو" },
    ],
    reduction_reason: [],
  });
  createAssignmentMock.mockResolvedValue({ id: "as-2" });
  updateAssignmentMock.mockResolvedValue({ id: "as-1" });
  upsertYearlyMock.mockResolvedValue({ id: "yp-2" });
});

afterEach(cleanup);

function renderPage() {
  return PersonnelDetailPage({
    params: Promise.resolve({ id: PERSON_ID }),
  });
}

describe("PersonnelDetailPage", () => {
  it("shows the profile, yearly hours, assignments and the edit forms", async () => {
    render(await renderPage());

    expect(screen.getByText("جواد شیخ اعظمی")).toBeTruthy();
    expect(screen.getByText("6250035990")).toBeTruthy();
    expect(screen.getByText("100200").getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("مرد")).toBeTruthy();
    expect(screen.getByText("1360/01/01").getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("01144661234").getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("۱۸ سال و ۴ ماه و ۱۰ روز")).toBeTruthy();
    expect(screen.getByText("کاهش به دلیل پست ستادی")).toBeTruthy();
    expect(screen.getAllByText("دبستان شهید بهشتی").length).toBeGreaterThan(0);
    expect(screen.getAllByText("عربی").length).toBeGreaterThan(0);
    expect(document.querySelector('input[name="obligatedHoursTarget"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /ثبت موظفی سالانه/ }));
    expect(document.querySelector('input[name="obligatedHoursTarget"]')).toBeTruthy();
    expect(screen.getByText("افزودن ابلاغ")).toBeTruthy();
    expect(screen.getByRole("button", { name: /بایگانی پرونده/ })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /ویرایش/ }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /افزودن ابلاغ/ }));
    expect(screen.getByText("افزودن ابلاغ (چند ردیف هم‌زمان)")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /ویرایش مشخصات/ })
        .getAttribute("href")
    ).toBe(`/personnel/${PERSON_ID}/edit`);
    expect(getPersonnelDetailMock).toHaveBeenCalledWith(
      editorUser,
      PERSON_ID,
      "127.0.0.1"
    );
  });

  it("shows the edited staff category label on the profile header", async () => {
    catalogOptionsMock.mockResolvedValue({
      staff_category: [
        { value: "school_staff", label: "همکاران آموزشی" },
        { value: "admin_staff", label: "کادر اداری" },
        { value: "both", label: "هر دو" },
      ],
    });

    render(await renderPage());

    expect(screen.getByText("همکاران آموزشی")).toBeTruthy();
    expect(screen.queryByText("کادر مدرسه")).toBeNull();
  });

  it("hides the edit forms from a read-only viewer", async () => {
    getCurrentUserMock.mockResolvedValue(partnerUser);

    render(await renderPage());

    expect(screen.queryByText("ثبت موظفی سالانه")).toBeNull();
    expect(screen.queryByText("افزودن ابلاغ (چند ردیف هم‌زمان)")).toBeNull();
    expect(screen.queryByRole("link", { name: /ویرایش مشخصات/ })).toBeNull();
  });

  it("renders the not-found page when the person is missing", async () => {
    getPersonnelDetailMock.mockRejectedValue(
      new NotFoundError("پرونده پرسنلی یافت نشد.")
    );

    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("creates every filled assignment row in one action", async () => {
    const data = new FormData();
    data.set("personnelId", PERSON_ID);
    data.set("academicYearId", YEAR_ID);
    data.set("rowCount", "2");
    data.set("row0_orgUnitId", UNIT_ID);
    data.set("row0_positionId", "");
    data.set("row0_roleType", "principal");
    data.set("row0_disciplineId", "");
    data.set("row0_obligatedHours", "12");
    data.set("row0_nonObligatedHours", "");
    data.set("row1_orgUnitId", UNIT_ID);
    data.set("row1_roleType", "teacher");
    data.set("row1_disciplineId", DISCIPLINE_ID);
    data.set("row1_obligatedHours", "12");
    data.set("row1_nonObligatedHours", "2");

    const result = await saveAssignmentsAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(createAssignmentMock).toHaveBeenCalledTimes(2);
    expect(createAssignmentMock).toHaveBeenNthCalledWith(
      1,
      editorUser,
      expect.objectContaining({
        academicYearId: YEAR_ID,
        personnelId: PERSON_ID,
        orgUnitId: UNIT_ID,
        roleType: "principal",
        obligatedHours: 12,
        nonObligatedHours: 0,
      }),
      "127.0.0.1"
    );
    expect(createAssignmentMock).toHaveBeenNthCalledWith(
      2,
      editorUser,
      expect.objectContaining({
        roleType: "teacher",
        teachingDisciplineId: DISCIPLINE_ID,
        obligatedHours: 12,
        nonObligatedHours: 2,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith(`/personnel/${PERSON_ID}`);
  });

  it("saves the yearly obligated hours through the action", async () => {
    const data = new FormData();
    data.set("personnelId", PERSON_ID);
    data.set("academicYearId", YEAR_ID);
    data.set("obligatedHoursTarget", "18");

    const result = await saveYearlyProfileAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(upsertYearlyMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        personnelId: PERSON_ID,
        academicYearId: YEAR_ID,
        obligatedHoursTarget: 18,
      }),
      "127.0.0.1"
    );
  });

  it("updates an existing assignment through updateAssignmentAction", async () => {
    const data = new FormData();
    data.set("assignmentId", "55555555-5555-4555-8555-555555555555");
    data.set("personnelId", PERSON_ID);
    data.set("orgUnitId", UNIT_ID);
    data.set("roleType", "teacher");
    data.set("teachingDisciplineId", DISCIPLINE_ID);
    data.set("obligatedHours", "18");
    data.set("nonObligatedHours", "4");
    data.set("status", "active");

    const result = await updateAssignmentAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(updateAssignmentMock).toHaveBeenCalledWith(
      editorUser,
      "55555555-5555-4555-8555-555555555555",
      expect.objectContaining({
        orgUnitId: UNIT_ID,
        roleType: "teacher",
        teachingDisciplineId: DISCIPLINE_ID,
        obligatedHours: 18,
        nonObligatedHours: 4,
        status: "active",
      }),
      "127.0.0.1"
    );
  });
});
