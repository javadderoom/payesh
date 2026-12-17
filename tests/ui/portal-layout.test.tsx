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

const { redirectMock, getCurrentUserMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

import PortalLayout from "@/app/(portal)/layout";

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
  redirectMock.mockClear();
  getCurrentUserMock.mockReset();
});

afterEach(cleanup);

const signedInUser = {
  fullName: "کاربر آزمایشی",
  roleKeys: ["hr_specialist"],
  permissions: ["personnel:view"],
  mustChangePassword: false,
};

describe("PortalLayout", () => {
  it("renders the shell with only the navigation the user may see", async () => {
    getCurrentUserMock.mockResolvedValue(signedInUser);

    const { container } = render(
      await PortalLayout({ children: <p>محتوای داشبورد</p> })
    );

    // The aurora backdrop is what the frosted surfaces bend; without it the
    // whole portal collapses back to flat grey.
    expect(container.querySelector(".app-stage")).toBeTruthy();
    expect(screen.getByText("کاربر آزمایشی")).toBeTruthy();
    expect(screen.getByText("داشبورد")).toBeTruthy();
    expect(screen.getByText("سازمان و پرسنل")).toBeTruthy();
    expect(screen.getAllByText("پرسنل").length).toBeGreaterThan(0);
    expect(screen.queryByText("واحدهای سازمانی")).toBeNull();
    expect(screen.queryByText("کاربران")).toBeNull();
    expect(screen.queryByText("نقش‌ها و دسترسی‌ها")).toBeNull();
    expect(screen.queryByText("مدیریت")).toBeNull();
    expect(screen.getByText("محتوای داشبورد")).toBeTruthy();
  });

  it("redirects anonymous visitors to the login page", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    await expect(PortalLayout({ children: null })).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
  });

  it("forces a password change before the portal opens", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...signedInUser,
      mustChangePassword: true,
    });

    await expect(PortalLayout({ children: null })).rejects.toThrow(
      "NEXT_REDIRECT:/change-password"
    );
  });
});
