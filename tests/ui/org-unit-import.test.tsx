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

const {
  redirectMock,
  getCurrentUserMock,
  listAcademicYearsMock,
  previewOrgUnitImportMock,
  importOrgUnitsFromJsonMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getCurrentUserMock: vi.fn(),
  listAcademicYearsMock: vi.fn(),
  previewOrgUnitImportMock: vi.fn(),
  importOrgUnitsFromJsonMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/catalogs/service", () => ({
  listAcademicYears: listAcademicYearsMock,
}));

vi.mock("@/modules/ingestion/org-unit-import-service", () => ({
  previewOrgUnitImport: previewOrgUnitImportMock,
  importOrgUnitsFromJson: importOrgUnitsFromJsonMock,
}));

import OrgUnitImportPage from "@/app/(portal)/org-units/import/page";
import { orgUnitImportAction } from "@/app/(portal)/org-units/import/actions";

const editorUser = {
  id: "u1",
  username: "edu",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس آموزش",
  mustChangePassword: false,
  roleKeys: ["education_specialist"],
  permissions: ["org_units:view", "org_units:edit"],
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
  getCurrentUserMock.mockResolvedValue(editorUser);
  listAcademicYearsMock.mockResolvedValue([
    {
      id: "22222222-2222-4222-8222-222222222222",
      code: "1405-1406",
      title: "سال تحصیلی ۱۴۰۵-۱۴۰۶",
      isCurrent: true,
    },
  ]);
});

afterEach(cleanup);

describe("OrgUnitImportPage and actions", () => {
  it("renders upload form and options for users with org_units:edit", async () => {
    render(await OrgUnitImportPage());

    expect(screen.getByText("ورود گروهی واحدهای سازمانی")).toBeTruthy();
    expect(screen.getByLabelText("فایل واحدهای سازمانی")).toBeTruthy();
    expect(screen.getByText("نادیده‌گرفتن ردیف‌های اصلاح‌شده ۰ ساعته")).toBeTruthy();
    expect(screen.getByText("ورود ابلاغ‌های پرسنل منطبق‌شده")).toBeTruthy();
    expect(screen.getByRole("button", { name: "پیش‌نمایش" })).toBeTruthy();
  });

  it("redirects view-only users", async () => {
    getCurrentUserMock.mockResolvedValue({
      ...editorUser,
      permissions: ["org_units:view"],
    });

    await expect(OrgUnitImportPage()).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("rejects missing file, wrong extension, and invalid JSON", async () => {
    const empty = new FormData();
    expect((await orgUnitImportAction({ ok: false }, empty)).error).toBe(
      "فایلی انتخاب نشده است."
    );

    const wrongExt = new FormData();
    wrongExt.set("file", new File(["{}"], "units.xlsx"));
    expect((await orgUnitImportAction({ ok: false }, wrongExt)).error).toContain(
      "JSON"
    );

    const badJson = new FormData();
    badJson.set("file", new File(["{broken"], "units.json"));
    expect((await orgUnitImportAction({ ok: false }, badJson)).error).toBe(
      "محتوای فایل JSON نامعتبر است."
    );
  });

  it("previews and commits a valid JSON upload", async () => {
    const previewData = {
      format: "org_units_raw" as const,
      totalUnits: 2,
      newUnitsCount: 2,
      existingUnitsCount: 0,
      totalNeedRows: 0,
      acceptedNeedRows: 0,
      skippedZeroNeedRows: 0,
      newNeedRows: 0,
      existingNeedRows: 0,
      totalSignifRows: 0,
      matchedSignifRows: 0,
      unmatchedSignifRows: 0,
      missingPersonnelCodeSignifRows: 0,
      unmatchedPersonnelSample: [],
      warnings: [],
    };
    previewOrgUnitImportMock.mockResolvedValue(previewData);

    const fdPreview = new FormData();
    fdPreview.set("step", "preview");
    fdPreview.set("scope", "all");
    fdPreview.set("file", new File([JSON.stringify({ items: [] })], "units.json"));

    const pRes = await orgUnitImportAction({ ok: false }, fdPreview);
    expect(pRes).toEqual({ ok: true, preview: previewData });
    expect(previewOrgUnitImportMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        filename: "units.json",
        scope: "all",
        skipZeroHours: true,
        includeAssignments: true,
      })
    );

    const outcomeData = { runId: "run-1", unitsInserted: 2 };
    importOrgUnitsFromJsonMock.mockResolvedValue(outcomeData);
    const fdImport = new FormData();
    fdImport.set("step", "import");
    fdImport.set("scope", "active_only");
    fdImport.set("skipZeroHours", "false");
    fdImport.set("includeAssignments", "false");
    fdImport.set("file", new File([JSON.stringify({ items: [] })], "units.json"));

    const iRes = await orgUnitImportAction({ ok: false }, fdImport);
    expect(iRes).toEqual({ ok: true, outcome: outcomeData });
    expect(importOrgUnitsFromJsonMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        scope: "active_only",
        skipZeroHours: false,
        includeAssignments: false,
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/org-units");
  });
});
