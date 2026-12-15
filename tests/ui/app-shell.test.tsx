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
        { href: "/personnel", label: "پرسنل", permission: "personnel.read" },
        { href: "/admin", label: "مدیریت", permission: "admin.manage" },
      ]}
      title="داشبورد"
    >
      <p>محتوای صفحه</p>
    </AppShell>
  );
}

describe("AppShell", () => {
  it("hides navigation items the user has no permission for", () => {
    renderShell();

    expect(screen.getByText("پرسنل")).toBeTruthy();
    expect(screen.queryByText("مدیریت")).toBeNull();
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
