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
  getCurrentUserMock,
  listUsersMock,
  listRolesMock,
  createUserByAdminMock,
  deactivateUserMock,
  activateUserMock,
  updateUserRolesMock,
  resetUserPasswordByAdminMock,
  revalidatePathMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listUsersMock: vi.fn(),
  listRolesMock: vi.fn(),
  createUserByAdminMock: vi.fn(),
  deactivateUserMock: vi.fn(),
  activateUserMock: vi.fn(),
  updateUserRolesMock: vi.fn(),
  resetUserPasswordByAdminMock: vi.fn(),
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

vi.mock("@/modules/admin/service", () => ({
  listUsers: listUsersMock,
  listRoles: listRolesMock,
  createUserByAdmin: createUserByAdminMock,
  deactivateUser: deactivateUserMock,
  activateUser: activateUserMock,
  updateUserRoles: updateUserRolesMock,
  resetUserPasswordByAdmin: resetUserPasswordByAdminMock,
}));

import AdminUsersPage from "@/app/(portal)/admin/users/page";
import {
  createUserAction,
  toggleUserActiveAction,
} from "@/app/(portal)/admin/users/actions";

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

const users = [
  {
    id: "u-2",
    username: "hr_user",
    nationalCode: "0012345678",
    mobile: "09120000000",
    fullName: "کارشناس نیروی انسانی",
    mustChangePassword: true,
    isActive: true,
    totpEnabled: false,
    createdAt: new Date("2026-09-01T00:00:00Z"),
    updatedAt: new Date("2026-09-01T00:00:00Z"),
    roleIds: ["r-1"],
    roleKeys: ["hr_specialist"],
    roleTitles: ["کارشناس نیروی انسانی"],
  },
];

const roles = [{ id: "r-1", title: "کارشناس نیروی انسانی" }];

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
  getCurrentUserMock.mockResolvedValue(user);
  listUsersMock.mockResolvedValue(users);
  listRolesMock.mockResolvedValue(roles);
  createUserByAdminMock.mockResolvedValue({ id: "u-3" });
  deactivateUserMock.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe("AdminUsersPage", () => {
  it("renders users, role chips and the create form", async () => {
    render(await AdminUsersPage());

    expect(screen.getByText("۱ کاربر فعال از ۱ کاربر")).toBeTruthy();
    expect(
      screen.getAllByText("کارشناس نیروی انسانی").length
    ).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("تغییر رمز در ورود بعدی")).toHaveLength(2);
    expect(screen.getAllByText("نقش‌ها").length).toBeGreaterThan(0);
    expect(screen.getAllByText("بازنشانی رمز").length).toBeGreaterThan(0);
    expect(document.querySelector('input[name="fullName"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /ساخت کاربر جدید/ }));
    expect(document.querySelector('input[name="fullName"]')).toBeTruthy();
  });

  it("creates a user with the chosen role", async () => {
    const data = new FormData();
    data.set("fullName", "کاربر جدید");
    data.set("username", "new_user");
    data.set("nationalCode", "0012345678");
    data.set("mobile", "09120000001");
    data.set("temporaryPassword", "TempPass!1405");
    data.set("roleId", "11111111-1111-4111-8111-111111111111");

    const result = await createUserAction({ ok: false }, data);

    expect(result).toEqual({ ok: true });
    expect(createUserByAdminMock).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        username: "new_user",
        roleIds: ["11111111-1111-4111-8111-111111111111"],
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/users");
  });

  it("deactivates an active user through the toggle action", async () => {
    const data = new FormData();
    data.set("userId", "22222222-2222-4222-8222-222222222222");
    data.set("isActive", "true");

    const result = await toggleUserActiveAction({ ok: false }, data);

    expect(result).toMatchObject({
      ok: true,
      message: "کاربر غیرفعال شد.",
    });
    expect(typeof result.timestamp).toBe("number");
    expect(deactivateUserMock).toHaveBeenCalledWith(
      user,
      "22222222-2222-4222-8222-222222222222",
      "127.0.0.1"
    );
    expect(activateUserMock).not.toHaveBeenCalled();
  });

  it("redirects users without admin:manage_users_roles", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(AdminUsersPage()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(listUsersMock).not.toHaveBeenCalled();
  });
});
