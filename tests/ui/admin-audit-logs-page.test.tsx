// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseJalaliDate } from "@/core/jalali";

const { redirectMock, getCurrentUserMock, queryAuditLogsMock } = vi.hoisted(
  () => ({
    redirectMock: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    }),
    getCurrentUserMock: vi.fn(),
    queryAuditLogsMock: vi.fn(),
  })
);

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("@/core/audit/audit-service", () => ({
  queryAuditLogs: queryAuditLogsMock,
}));

import AdminAuditLogsPage from "@/app/(portal)/admin/audit-logs/page";

const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const user = {
  id: "u1",
  username: "deroom",
  nationalCode: "6250035990",
  mobile: "09211351330",
  fullName: "جواد شیخ اعظمی",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: ["admin:view_audit_logs"],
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
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
  queryAuditLogsMock.mockResolvedValue({
    items: [
      {
        id: "log-1",
        actorId: "u1",
        actorName: "جواد شیخ اعظمی",
        actorUsername: "deroom",
        action: "personnel.view",
        module: "personnel",
        entityId: "p-1",
        metadata: null,
        ipAddress: "127.0.0.1",
        createdAt: new Date("2026-09-01T10:00:00Z"),
      },
    ],
    total: 1,
    page: 1,
    pageSize: 25,
  });
});

afterEach(cleanup);

describe("AdminAuditLogsPage", () => {
  it("renders audit rows with actor, module label and action", async () => {
    render(await AdminAuditLogsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getAllByText("جواد شیخ اعظمی").length).toBeGreaterThan(0);
    expect(screen.getAllByText("پرسنل").length).toBeGreaterThan(0);
    expect(screen.getAllByText("personnel.view").length).toBeGreaterThan(0);
    expect(screen.getByText("۱ رویداد ممیزی ثبت‌شده")).toBeTruthy();
  });

  it("turns Jalali filter dates into Tehran day boundaries", async () => {
    render(
      await AdminAuditLogsPage({
        searchParams: Promise.resolve({
          module: "personnel",
          action: "personnel.view",
          from: "1405/09/01",
          to: "1405/09/02",
        }),
      })
    );

    const fromDay = parseJalaliDate("1405/09/01");
    const toDay = parseJalaliDate("1405/09/02");
    expect(queryAuditLogsMock).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        module: "personnel",
        action: "personnel.view",
        from: new Date(fromDay.getTime() - TEHRAN_OFFSET_MS),
        to: new Date(toDay.getTime() + DAY_MS - TEHRAN_OFFSET_MS - 1),
        page: 1,
      })
    );
  });

  it("ignores an unparsable date instead of failing", async () => {
    render(
      await AdminAuditLogsPage({
        searchParams: Promise.resolve({ from: "نامعتبر" }),
      })
    );

    expect(queryAuditLogsMock).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ from: undefined, to: undefined })
    );
  });

  it("redirects users without admin:view_audit_logs", async () => {
    getCurrentUserMock.mockResolvedValue({ ...user, permissions: [] });

    await expect(
      AdminAuditLogsPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_REDIRECT:/");
    expect(queryAuditLogsMock).not.toHaveBeenCalled();
  });
});
