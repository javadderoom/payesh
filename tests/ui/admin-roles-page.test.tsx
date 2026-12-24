// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock, getCurrentUserMock, listRolesMock, saveRoleMock, revalidatePathMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listRolesMock: vi.fn(),
  saveRoleMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("@/modules/admin/service", () => ({
  listRoles: listRolesMock,
  saveRole: saveRoleMock,
}));

import AdminRolesPage from "@/app/(portal)/admin/roles/page";

const user = {
  id: "u1",
  username: "deroom",
  nationalCode: "6250035990",
  mobile: "09211351330",
  fullName: "جواد شیخ اعظمی",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: ["admin:manage_users_roles"],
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
  listRolesMock.mockResolvedValue([
    {
      id: "r-1",
      key: "super_admin",
      title: "مدیر سامانه",
      description: "دسترسی کامل",
      permissions: ["admin:manage_users_roles", "personnel:view"],
      isSystem: true,
    },
  ]);
});

afterEach(cleanup);

describe("AdminRolesPage", () => {
  it("lists roles with their permission labels", async () => {
    render(await AdminRolesPage());

    expect(screen.getByText("مدیر سامانه")).toBeTruthy();
    expect(screen.getByText("super_admin")).toBeTruthy();
    expect(screen.getByText("سیستمی")).toBeTruthy();
    expect(screen.getByText("مدیریت کاربران و نقش‌ها")).toBeTruthy();
    expect(screen.getByText("مشاهده پرسنل")).toBeTruthy();
    expect(screen.getByText("۱ نقش تعریف‌شده")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /نقش جدید/ }));
    expect(screen.getByText("ایجاد نقش سفارشی")).toBeTruthy();
  });

  it("redirects users without admin:manage_users_roles", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(AdminRolesPage()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listRolesMock).not.toHaveBeenCalled();
  });
});
