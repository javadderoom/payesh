// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirectMock,
  getCurrentUserMock,
  listAcademicYearsMock,
  listPositionsMock,
  listTeachingDisciplinesMock,
  listCatalogItemsMock,
  setCurrentAcademicYearMock,
  createAcademicYearMock,
  createPositionMock,
  updatePositionMock,
  createDisciplineMock,
  updateDisciplineMock,
  createCatalogItemMock,
  updateCatalogItemMock,
  syncCatalogItemsMock,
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
  listCatalogItemsMock: vi.fn(),
  setCurrentAcademicYearMock: vi.fn(),
  createAcademicYearMock: vi.fn(),
  createPositionMock: vi.fn(),
  updatePositionMock: vi.fn(),
  createDisciplineMock: vi.fn(),
  updateDisciplineMock: vi.fn(),
  createCatalogItemMock: vi.fn(),
  updateCatalogItemMock: vi.fn(),
  syncCatalogItemsMock: vi.fn(),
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
  listCatalogItems: listCatalogItemsMock,
  setCurrentAcademicYear: setCurrentAcademicYearMock,
  createAcademicYear: createAcademicYearMock,
  createPosition: createPositionMock,
  updatePosition: updatePositionMock,
  createTeachingDiscipline: createDisciplineMock,
  updateTeachingDiscipline: updateDisciplineMock,
  createCatalogItem: createCatalogItemMock,
  updateCatalogItem: updateCatalogItemMock,
  syncCatalogItemsFromExistingRecords: syncCatalogItemsMock,
}));

import AdminCatalogsIndexPage from "@/app/(portal)/admin/catalogs/page";
import AdminCatalogsSectionPage from "@/app/(portal)/admin/catalogs/[section]/page";
import {
  saveCatalogItemAction,
  setCurrentYearAction,
  syncCatalogItemsAction,
} from "@/app/(portal)/admin/catalogs/actions";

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
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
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
  listAcademicYearsMock.mockResolvedValue([
    { id: "y-1", code: "1405-1406", title: "سال تحصیلی ۱۴۰۵-۱۴۰۶", isCurrent: true },
    { id: "y-2", code: "1404-1405", title: "سال تحصیلی ۱۴۰۴-۱۴۰۵", isCurrent: false },
  ]);
  listPositionsMock.mockResolvedValue([
    {
      id: "pos-1",
      code: "principal",
      title: "مدیر مدرسه",
      roleType: "principal",
      defaultObligatedHours: "36.00",
      requiresDiscipline: false,
      isActive: true,
    },
  ]);
  listTeachingDisciplinesMock.mockResolvedValue([
    { id: "d-1", name: "عربی", code: "AR", aliases: ["عربی متوسطه"], isActive: true },
  ]);
  listCatalogItemsMock.mockResolvedValue([
    {
      id: "ci-1",
      category: "education_level",
      code: "ابتدایی",
      label: "ابتدایی",
      sortOrder: 1,
      isActive: true,
      isSystem: true,
    },
  ]);
  setCurrentAcademicYearMock.mockResolvedValue({ id: "y-2" });
  createCatalogItemMock.mockResolvedValue({ id: "ci-new" });
  updatePositionMock.mockResolvedValue({ id: "pos-1" });
  updateDisciplineMock.mockResolvedValue({ id: "d-1" });
  updateCatalogItemMock.mockResolvedValue({ id: "ci-1" });
  syncCatalogItemsMock.mockResolvedValue({ insertedCount: 4 });
});

afterEach(cleanup);

describe("AdminCatalogsPage", () => {
  it("redirects /admin/catalogs to /admin/catalogs/years and renders each section without in-page tabs", async () => {
    await expect(AdminCatalogsIndexPage()).rejects.toThrow(
      "NEXT_REDIRECT:/admin/catalogs/years"
    );

    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "years" }),
      })
    );
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("1405-1406")).toBeTruthy();
    expect(screen.getByText("جاری")).toBeTruthy();
    expect(screen.getByText("تعیین به‌عنوان جاری")).toBeTruthy();
    cleanup();

    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "positions" }),
      })
    );
    expect(screen.getByText("مدیر مدرسه")).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "کد" })).toBeNull();
    expect(screen.queryByText("principal")).toBeNull();
    expect(screen.getByText("۳۶ ساعت")).toBeTruthy();
    cleanup();

    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "disciplines" }),
      })
    );
    expect(screen.getByText("عربی")).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "کد" })).toBeNull();
    expect(screen.queryByText("AR")).toBeNull();
    expect(screen.getByText("عربی متوسطه")).toBeTruthy();
    cleanup();

    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "lookups" }),
      })
    );
    expect(screen.getAllByText("ابتدایی").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("columnheader", { name: "کد ذخیره‌شونده" })
    ).toBeNull();
    const systemBadge = screen.getByText("سیستمی");
    const badgeGroup = systemBadge.parentElement;
    expect(badgeGroup?.className).toContain("inline-flex");
    expect(badgeGroup?.className).toContain("gap-2");
    expect(badgeGroup?.children[0]?.textContent).toBe("ابتدایی");
    expect(badgeGroup?.children[1]?.textContent).toBe("سیستمی");
    expect(
      screen.getByRole("button", { name: /همگام‌سازی از داده‌های موجود/ })
    ).toBeTruthy();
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
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/catalogs", "layout");
  });

  it("creates lookup items and syncs existing values via server actions", async () => {
    const data = new FormData();
    data.set("category", "governance_type");
    data.set("label", "هیأت امنایی");
    data.set("sortOrder", "3");

    const created = await saveCatalogItemAction({ ok: false }, data);
    expect(created.ok).toBe(true);
    expect(createCatalogItemMock).toHaveBeenCalledWith(
      user,
      {
        category: "governance_type",
        code: "هیأت امنایی",
        label: "هیأت امنایی",
        sortOrder: 3,
      },
      "127.0.0.1"
    );

    const synced = await syncCatalogItemsAction();
    expect(synced.ok).toBe(true);
    expect(syncCatalogItemsMock).toHaveBeenCalledWith(user, "127.0.0.1");
  });

  it("keeps dialogs usable after a successful save instead of replaying the old result", async () => {
    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "positions" }),
      })
    );

    // First open + successful save closes the dialog and shows one toast.
    fireEvent.click(screen.getByRole("button", { name: "ویرایش" }));
    expect(screen.getByText("ذخیره تغییرات")).toBeTruthy();
    fireEvent.submit(screen.getByText("ذخیره تغییرات").closest("form")!);

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("سمت ویرایش شد.")
    );
    expect(updatePositionMock).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByText("ذخیره تغییرات")).toBeNull()
    );

    // Opening the dialog again must not replay the previous success effect.
    fireEvent.click(screen.getByRole("button", { name: /افزودن سمت/ }));
    await waitFor(() => expect(screen.getByText("ثبت سمت")).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText("ثبت سمت")).toBeTruthy();
    expect(toastSuccess).toHaveBeenCalledTimes(1);

    // Same for lookup dialogs after editing one item.
    cleanup();
    render(
      await AdminCatalogsSectionPage({
        params: Promise.resolve({ section: "lookups" }),
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "ویرایش" }));
    fireEvent.submit(screen.getByText("ذخیره تغییرات").closest("form")!);
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("آیتم کاتالوگ ویرایش شد.")
    );
    await waitFor(() =>
      expect(screen.queryByText("ذخیره تغییرات")).toBeNull()
    );
    fireEvent.click(screen.getByRole("button", { name: /افزودن مقدار/ }));
    await waitFor(() => expect(screen.getByText("ثبت مقدار")).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText("ثبت مقدار")).toBeTruthy();
    expect(toastSuccess).toHaveBeenCalledTimes(2);
  });

  it("redirects users without admin:manage_catalogs", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(AdminCatalogsIndexPage()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listAcademicYearsMock).not.toHaveBeenCalled();
  });
});
