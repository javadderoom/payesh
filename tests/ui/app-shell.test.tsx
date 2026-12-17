// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";

const { push, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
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
  // jsdom has no modal dialog implementation; the confirm only needs the state.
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

function renderShell() {
  return render(
    <AppShell
      user={{ fullName: "کاربر آزمایشی", permissions: ["personnel.read"] }}
      navItems={[
        {
          href: "/personnel",
          label: "پرسنل",
          permission: "personnel.read",
          group: "سازمان و پرسنل",
        },
        {
          href: "/admin",
          label: "کاربران",
          permission: "admin.manage",
          group: "مدیریت",
        },
      ]}
      title="داشبورد"
    >
      <p>محتوای صفحه</p>
    </AppShell>
  );
}

describe("AppShell", () => {
  it("floats the content pane with the sidebar's inset and corners", () => {
    renderShell();

    const pane = screen.getByText("محتوای صفحه").closest(".portal-pane");
    expect(pane).toBeTruthy();
    // Same soft corner as the sidebar panel and the same 8px window inset.
    expect(pane?.className).toContain("rounded-[var(--lg-sidebar-radius,16px)]");
    expect(pane?.closest("main")?.className).toContain(
      "m-[var(--lg-sidebar-inset,8px)]"
    );
    // The header sits inside the pane, so they share one rounded surface.
    expect(pane?.querySelector("header")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "داشبورد" })).toBeTruthy();
  });

  it("groups the menu by section and hides items without permission", () => {
    renderShell();

    expect(screen.getByText("سازمان و پرسنل")).toBeTruthy();
    expect(screen.getAllByText("پرسنل").length).toBeGreaterThan(0);
    // The admin group disappears whole when its only item is not allowed.
    expect(screen.queryAllByText("مدیریت")).toHaveLength(0);
    expect(screen.queryByText("کاربران")).toBeNull();
    expect(screen.getByText("کاربر آزمایشی")).toBeTruthy();
    expect(screen.getByText("محتوای صفحه")).toBeTruthy();
  });

  it("asks before logging out, then returns to the login page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderShell();
    fireEvent.click(screen.getByText("خروج"));

    // The menu row only asks; nothing is sent until the dialog is confirmed.
    expect(
      screen.getByText(
        "از حساب کاربری خارج می‌شوید؟ برای ادامه باید دوباره وارد شوید."
      )
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "بله، خروج" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the session when logging out is cancelled", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderShell();
    fireEvent.click(screen.getByText("خروج"));
    fireEvent.click(screen.getByRole("button", { name: "انصراف" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
});
