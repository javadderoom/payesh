// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";

const { push, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/personnel",
  useRouter: () => ({ push, refresh }),
}));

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
  // jsdom has no modal dialog implementation; the sheet only needs the state.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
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
  push.mockClear();
  refresh.mockClear();
});

afterEach(cleanup);

const navItems = [
  { href: "/", label: "داشبورد", shortLabel: "خانه", group: "عمومی" },
  {
    href: "/org-units",
    label: "واحدهای سازمانی",
    shortLabel: "واحدها",
    group: "سازمان و پرسنل",
  },
  { href: "/personnel", label: "پرسنل", shortLabel: "پرسنل", group: "سازمان و پرسنل" },
  { href: "/reports", label: "گزارش‌ها", shortLabel: "گزارش‌ها", group: "گزارش‌ها" },
  {
    href: "/admin/catalogs",
    label: "کاتالوگ‌ها",
    shortLabel: "کاتالوگ‌ها",
    group: "مدیریت",
  },
];

describe("MobileTabBar", () => {
  it("keeps at most four tabs, marks the current section and hides the rest", () => {
    render(<MobileTabBar navItems={navItems} fullName="کاربر آزمایشی" />);

    for (const name of ["خانه", "واحدها", "پرسنل", "گزارش‌ها"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(screen.queryByRole("button", { name: "کاتالوگ‌ها" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "پرسنل" }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("button", { name: "خانه" }).getAttribute("aria-current")
    ).toBeNull();
  });

  it("opens the menu sheet for what the dock cannot hold and navigates", () => {
    render(<MobileTabBar navItems={navItems} fullName="کاربر آزمایشی" />);

    expect(screen.queryByText("مدیریت")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "منو" }));

    // The overflow keeps its menu section heading inside the sheet.
    expect(screen.getByText("مدیریت")).toBeTruthy();
    expect(screen.getByText("کاربر آزمایشی")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "کاتالوگ‌ها" }));

    expect(push).toHaveBeenCalledWith("/admin/catalogs");
  });

  it("asks in the menu sheet before signing out", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    render(<MobileTabBar navItems={navItems} fullName="کاربر آزمایشی" />);
    fireEvent.click(screen.getByRole("button", { name: "منو" }));
    fireEvent.click(screen.getByRole("button", { name: /خروج از حساب/ }));

    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "بله، خروج" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
    });
    expect(refresh).toHaveBeenCalled();
  });
});
