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

  it("logs out and returns to the login page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderShell();
    fireEvent.click(screen.getByText("خروج"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
    expect(refresh).toHaveBeenCalled();
  });
});
