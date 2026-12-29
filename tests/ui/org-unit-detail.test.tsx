// @vitest-environment jsdom
import type { ReactNode } from "react";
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
  routerReplaceMock,
  getCurrentUserMock,
  getOrgUnitDetailMock,
  listUnitStaffingNeedsMock,
  listOrgUnitAssignmentsMock,
  upsertUnitStaffingNeedMock,
  softDeleteUnitStaffingNeedMock,
  listAcademicYearsMock,
  listPositionsMock,
  listTeachingDisciplinesMock,
  catalogOptionsMock,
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
  routerReplaceMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  getOrgUnitDetailMock: vi.fn(),
  listUnitStaffingNeedsMock: vi.fn(),
  listOrgUnitAssignmentsMock: vi.fn(),
  upsertUnitStaffingNeedMock: vi.fn(),
  softDeleteUnitStaffingNeedMock: vi.fn(),
  listAcademicYearsMock: vi.fn(),
  listPositionsMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  catalogOptionsMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
  useRouter: () => ({ replace: routerReplaceMock, push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    scroll,
    children,
    ...rest
  }: {
    href: string;
    scroll?: boolean;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a
      href={href}
      data-scroll={scroll === undefined ? undefined : String(scroll)}
      {...rest}
    >
      {children}
    </a>
  ),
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
  listOrgUnitAssignments: listOrgUnitAssignmentsMock,
  upsertUnitStaffingNeed: upsertUnitStaffingNeedMock,
  softDeleteUnitStaffingNeed: softDeleteUnitStaffingNeedMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listAcademicYearsMock,
  listPositions: listPositionsMock,
  listTeachingDisciplines: listTeachingDisciplinesMock,
  listCatalogOptionsByCategories: catalogOptionsMock,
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
  permissions: ["org_units:view", "org_units:edit"],
};

const unit = {
  id: "ou-1",
  unitCode: "123456",
  parentUnitCode: "1286",
  name: "دبستان شهید بهشتی",
  unitType: "school",
  unitSubtype: "مدرسه",
  educationLevel: "ابتدایی",
  modality: "عادی",
  governanceType: "دولتی",
  genderType: "پسرانه",
  shiftType: "اول",
  subShiftType: "ثابت صبح",
  locationType: "داخلی-شهری",
  annexStatus: "مستقل",
  complexType: "غیر مجتمع",
  schoolGrade: 2,
  province: "مازندران",
  district: "چمستان",
  phone: "01144662211",
  postalCode: "4641112345",
  address: "خیابان اصلی",
  studentCount: 120,
  studentCountTotal: 145,
  dormStudentCount: 8,
  inclusiveStudentCount: 3,
  labCount: 1,
  workshopCount: 0,
  siteComputerCount: 12,
  kitchenCount: 0,
  diningHallCount: 0,
  janitorRoomCount: 1,
  classroomCount: 10,
  computerRoomCount: 2,
  isShahed: true,
  isQuranic: true,
  activityStatus: "فعال",
  parentSchool: { id: "ou-parent", unitCode: "96000001", name: "دبستان مادر" },
  annexes: [
    { id: "ou-annex", unitCode: "28011205", name: "ضمیمه شماره یک", isActive: true, studentCount: 40 },
  ],
  sourceMeta: { sourceType: "automated_connector", manualOverrides: ["phone"] },
  isActive: true,
  createdAt: new Date("2026-09-01T00:00:00Z"),
  updatedAt: new Date("2026-09-02T00:00:00Z"),
  createdByName: "جواد شیخ اعظمی",
  updatedByName: "کارشناس آموزش",
};

const needs = [
  {
    id: "need-1",
    externalKey: "266535538",
    roleType: "teacher",
    positionId: "pos-1",
    positionTitle: "دبیر",
    disciplineName: "عربی",
    requiredHours: "24.00",
    requiredHeadcount: 1,
    notes: null,
    teachingDisciplineId: "disc-1",
  },
];

const unitAssignments = [
  {
    id: "asg-1",
    personnelId: "p-1",
    firstName: "علی",
    lastName: "رضایی",
    nationalCode: "0010350829",
    personnelCode: "41890001",
    roleType: "teacher",
    positionId: "pos-1",
    positionTitle: "دبیر",
    teachingDisciplineId: "disc-1",
    disciplineName: "عربی",
    decreeNumber: "1405-77",
    obligatedHours: "18.00",
    nonObligatedHours: "2.00",
    status: "active",
  },
];

const years = [
  { id: "year-1", code: "1405-1406", title: "سال تحصیلی", isCurrent: true },
];
const positions = [{ id: "pos-1", title: "دبیر" }];
const disciplines = [{ id: "disc-1", name: "عربی" }];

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
  getOrgUnitDetailMock.mockResolvedValue(unit);
  listUnitStaffingNeedsMock.mockResolvedValue(needs);
  listOrgUnitAssignmentsMock.mockResolvedValue(unitAssignments);
  listAcademicYearsMock.mockResolvedValue(years);
  listPositionsMock.mockResolvedValue(positions);
  listTeachingDisciplinesMock.mockResolvedValue(disciplines);
  catalogOptionsMock.mockResolvedValue({
    unit_type: [
      { value: "school", label: "مدرسه" },
      { value: "admin_unit", label: "واحد اداری" },
    ],
  });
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
  it("shows enriched metadata, hour balance, needs, assignments and edit link", async () => {
    render(await renderPage());

    expect(screen.getByText("دبستان شهید بهشتی")).toBeTruthy();
    expect(screen.getByText("123456")).toBeTruthy();
    expect(screen.getByText("1286")).toBeTruthy();
    expect(screen.getByText("4641112345")).toBeTruthy();
    expect(screen.getByText("اول / ثابت صبح")).toBeTruthy();
    expect(screen.getByText("مازندران / چمستان")).toBeTruthy();
    expect(screen.getByText("دولتی")).toBeTruthy();
    expect(screen.getByText("آزمایشگاه: ۱")).toBeTruthy();
    expect(screen.getByText("کامپیوتر سایت: ۱۲")).toBeTruthy();
    expect(screen.getByText("دانش‌آموز خوابگاهی: ۸")).toBeTruthy();
    expect(screen.getByText("دانش‌آموز تلفیقی: ۳")).toBeTruthy();
    expect(screen.getByText("کلاس درس: ۱۰")).toBeTruthy();
    expect(screen.getByText("اتاق رایانه: ۲")).toBeTruthy();
    expect(screen.getByText("شاهد")).toBeTruthy();
    expect(screen.getByText("قرآنی")).toBeTruthy();
    expect(screen.getByRole("link", { name: /دبستان مادر/ }).getAttribute("href")).toBe(
      "/org-units/ou-parent"
    );
    expect(screen.getByRole("link", { name: /ضمیمه شماره یک/ }).getAttribute("href")).toBe(
      "/org-units/ou-annex"
    );
    expect(screen.getByText("phone")).toBeTruthy();
    expect(screen.getByRole("link", { name: /ویرایش واحد/ }).getAttribute("href")).toBe(
      "/org-units/ou-1/edit"
    );
    expect(screen.getByRole("button", { name: /بایگانی واحد/ })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "نیاز و تراز ساعتی" })
    ).toBeTruthy();
    expect(screen.getAllByText("کمبود").length).toBeGreaterThan(0);
    expect(screen.getAllByText("۲۰ ساعت").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/−\s*۴/).length).toBeGreaterThanOrEqual(1);
    // Details (externalKey, position title, notes) stay neatly collapsed until expanded.
    expect(screen.queryByText("#266535538")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /جزئیات/ })[0]);
    expect(screen.getAllByText("#266535538").length).toBeGreaterThan(0);
    for (const link of screen.getAllByRole("link", { name: "ویرایش" })) {
      expect(link.getAttribute("data-scroll")).toBe("false");
    }

    // Delete button opens an in-app confirmation dialog instead of window.confirm.
    const confirmSpy = vi.spyOn(window, "confirm");
    fireEvent.click(screen.getAllByRole("button", { name: "حذف" })[0]);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByText("حذف نیاز ساعتی")).toBeTruthy();
    expect(screen.getByRole("button", { name: "تأیید حذف" })).toBeTruthy();
    confirmSpy.mockRestore();

    expect(screen.getAllByText("علی رضایی")).toHaveLength(2);
    expect(screen.getByText("1405-77")).toBeTruthy();
    // Form is collapsed inside a popup until the trigger button is clicked.
    expect(screen.queryByText("سمت (اختیاری)")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /افزودن نیاز ساعتی/ }));
    expect(screen.getByText("سمت (اختیاری)")).toBeTruthy();
    expect(screen.getAllByText("۲۴ ساعت").length).toBeGreaterThanOrEqual(3);
  });

  it("shows the edited catalog label on the unit type badge", async () => {
    catalogOptionsMock.mockResolvedValue({
      unit_type: [
        { value: "school", label: "مدرسه ویژه" },
        { value: "admin_unit", label: "واحد اداری" },
      ],
    });

    render(await renderPage());

    expect(screen.getByText("مدرسه ویژه")).toBeTruthy();
    expect(screen.queryByText("مدرسه")).toBeNull();
  });

  it("hides edit controls and staffing need form for view-only users", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...user,
      permissions: ["org_units:view"],
    });

    render(await renderPage());

    expect(screen.queryByRole("link", { name: /ویرایش واحد/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /بایگانی واحد/ })).toBeNull();
    expect(screen.queryByText("افزودن نیاز ساعتی")).toBeNull();
    expect(screen.queryByText("ویرایش")).toBeNull();
    expect(screen.queryByText("عملیات")).toBeNull();
  });

  it("switches the form to edit mode for ?edit=<needId> and preserves positionId & externalKey", async () => {
    render(await renderPage({ edit: "need-1" }));

    expect(screen.getByText("ویرایش نیاز ساعتی")).toBeTruthy();
    const roleInput = document.querySelector(
      'input[name="roleType"]'
    ) as HTMLInputElement;
    const posInput = document.querySelector(
      'input[name="positionId"]'
    ) as HTMLInputElement;
    const extInput = document.querySelector(
      'input[name="externalKey"]'
    ) as HTMLInputElement;
    const hoursInput = document.querySelector(
      'input[name="requiredHours"]'
    ) as HTMLInputElement;

    expect(roleInput.value).toBe("teacher");
    expect(posInput.value).toBe("pos-1");
    expect(extInput.value).toBe("266535538");
    expect(hoursInput.value).toBe("24");
    expect(screen.getByText("ذخیره تغییرات")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "لغو ویرایش" }));
    expect(routerReplaceMock).toHaveBeenCalledWith("/org-units/ou-1", {
      scroll: false,
    });
  });

  it("keeps scroll position on edit links for single and expanded multi-need rows", async () => {
    listUnitStaffingNeedsMock.mockResolvedValue([
      needs[0],
      {
        ...needs[0],
        id: "need-2",
        externalKey: "266535539",
        positionTitle: "هنرآموز",
        requiredHours: "12.00",
      },
    ]);

    render(await renderPage());

    // Expand the multi-need row (state is shared across desktop and mobile views)
    fireEvent.click(screen.getAllByRole("button", { name: /جزئیات/ })[0]);

    const editLinks = screen.getAllByRole("link", { name: "ویرایش" });
    expect(editLinks.length).toBeGreaterThanOrEqual(4);
    for (const link of editLinks) {
      expect(link.getAttribute("data-scroll")).toBe("false");
    }
  });

  it("shows empty states when the unit has no needs or assignments", async () => {
    listUnitStaffingNeedsMock.mockResolvedValue([]);
    listOrgUnitAssignmentsMock.mockResolvedValue([]);

    render(await renderPage());

    expect(
      screen.getByText("برای این واحد هنوز نیاز ساعتی ثبت نشده است.")
    ).toBeTruthy();
    expect(
      screen.getByText("ابلاغ فعالی برای این واحد در سال تحصیلی جاری ثبت نشده است.")
    ).toBeTruthy();
  });

  it("validates and saves a staffing need including positionId through the server action", async () => {
    const unitId = "11111111-1111-4111-8111-111111111111";
    const yearId = "22222222-2222-4222-8222-222222222222";
    const disciplineId = "33333333-3333-4333-8333-333333333333";
    const positionId = "44444444-4444-4444-8444-444444444444";
    const data = new FormData();
    data.set("orgUnitId", unitId);
    data.set("academicYearId", yearId);
    data.set("roleType", "teacher");
    data.set("positionId", positionId);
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
        positionId,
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
