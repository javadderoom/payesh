// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirectMock,
  getCurrentUserMock,
  listAcademicYearsMock,
  listPositionsMock,
  listTeachingDisciplinesMock,
  setCurrentAcademicYearMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listAcademicYearsMock: vi.fn(),
  listPositionsMock: vi.fn(),
  listTeachingDisciplinesMock: vi.fn(),
  setCurrentAcademicYearMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listAcademicYearsMock,
  listPositions: listPositionsMock,
  listTeachingDisciplines: listTeachingDisciplinesMock,
  setCurrentAcademicYear: setCurrentAcademicYearMock,
}));

import AdminCatalogsPage from "@/app/(portal)/admin/catalogs/page";
import { setCurrentYearAction } from "@/app/(portal)/admin/catalogs/actions";

const user = {
  id: "u1",
  username: "deroom",
  nationalCode: "6250035990",
  mobile: "09211351330",
  fullName: "جواد شیخ اعظمی",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: ["admin:manage_catalogs"],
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
});

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
  listAcademicYearsMock.mockResolvedValue([
    { id: "y-1", code: "1405-1406", title: "سال تحصیلی ۱۴۰۵-۱۴۰۶", isCurrent: true },
    { id: "y-2", code: "1404-1405", title: "سال تحصیلی ۱۴۰۴-۱۴۰۵", isCurrent: false },
  ]);
  listPositionsMock.mockResolvedValue([
    {
      id: "pos-1",
      title: "مدیر مدرسه",
      roleType: "principal",
      defaultObligatedHours: "36.00",
      isActive: true,
    },
  ]);
  listTeachingDisciplinesMock.mockResolvedValue([
    { id: "d-1", name: "عربی", code: "AR" },
  ]);
  setCurrentAcademicYearMock.mockResolvedValue({ id: "y-2" });
});

afterEach(cleanup);

describe("AdminCatalogsPage", () => {
  it("lists academic years, positions and disciplines", async () => {
    render(await AdminCatalogsPage());

    expect(screen.getByText("1405-1406")).toBeTruthy();
    expect(screen.getByText("جاری")).toBeTruthy();
    expect(screen.getByText("تعیین به‌عنوان جاری")).toBeTruthy();
    expect(screen.getByText("مدیر مدرسه")).toBeTruthy();
    expect(screen.getByText("مدیر")).toBeTruthy();
    expect(screen.getByText("موظفی: ۳۶ ساعت")).toBeTruthy();
    expect(screen.getByText("عربی")).toBeTruthy();
  });

  it("promotes another year to current through the action", async () => {
    const data = new FormData();
    data.set("academicYearId", "22222222-2222-4222-8222-222222222222");

    const result = await setCurrentYearAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(setCurrentAcademicYearMock).toHaveBeenCalledWith(
      user,
      "22222222-2222-4222-8222-222222222222",
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/catalogs");
  });

  it("redirects users without admin:manage_catalogs", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(AdminCatalogsPage()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listAcademicYearsMock).not.toHaveBeenCalled();
  });
});
