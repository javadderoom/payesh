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
  revalidatePathMock,
  getCurrentUserMock,
  previewMock,
  importMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  revalidatePathMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  previewMock: vi.fn(),
  importMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

vi.mock("@/core/auth/auth-service", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/modules/ingestion/personnel-import-service", () => ({
  previewPersonnelImport: previewMock,
  importPersonnelFromCsv: importMock,
}));

import PersonnelImportPage from "@/app/(portal)/personnel/import/page";
import {
  importPersonnelAction,
  personnelImportAction,
  previewPersonnelImportAction,
} from "@/app/(portal)/personnel/import/actions";

const editorUser = {
  id: "u1",
  username: "hr",
  nationalCode: "0012345678",
  mobile: "09120000000",
  fullName: "کارشناس نیروی انسانی",
  mustChangePassword: false,
  roleKeys: ["hr_specialist"],
  permissions: ["personnel:view", "personnel:edit"],
};

const preview = {
  totalRows: 3,
  accepted: 2,
  newCount: 2,
  existingCount: 0,
  rejected: [
    {
      rowNumber: 4,
      personnelCode: "900003",
      fullName: "ناقص کد ملی",
      rawNationalCode: "0",
      employmentStatus: "شاغل",
      reason: "کد ملی فاقد مقدار معتبر است",
    },
  ],
  warnings: [{ message: "صفرهای ابتدایی کد ملی بازیابی شد", count: 2 }],
};

function csvFile(name = "staff.csv", content = "نام,کد ملی\nعلی,0012345679") {
  return new File([content], name, { type: "text/csv" });
}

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
  getCurrentUserMock.mockResolvedValue(editorUser);
  previewMock.mockResolvedValue(preview);
  importMock.mockResolvedValue({
    runId: "run-1",
    inserted: 2,
    updated: 0,
    skipped: 0,
    rejected: [],
  });
});

afterEach(cleanup);

describe("Personnel import page", () => {
  it("renders the upload form and hides it from users without edit access", async () => {
    render(await PersonnelImportPage());

    expect(screen.getByText("ورود گروهی کارمندان")).toBeTruthy();
    expect(screen.getByLabelText("فایل کارمندان")).toBeTruthy();
  });

  it("previews the uploaded file through the service", async () => {
    const data = new FormData();
    data.set("file", csvFile());

    const state = await previewPersonnelImportAction({ ok: false }, data);

    expect(state.ok).toBe(true);
    expect(state.preview).toEqual(preview);
    expect(previewMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        filename: "staff.csv",
        csv: expect.stringContaining("علی"),
      })
    );
  });

  it("passes corrected national codes into the import", async () => {
    const data = new FormData();
    data.set("file", csvFile());
    data.set("correction_4", "0012345679");

    const state = await importPersonnelAction({ ok: false }, data);

    expect(state.ok).toBe(true);
    expect(state.outcome?.inserted).toBe(2);
    expect(importMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({
        filename: "staff.csv",
        corrections: { "4": "0012345679" },
      }),
      "127.0.0.1"
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/personnel");
  });

  it("refuses an unsupported file type before reading it", async () => {
    const data = new FormData();
    data.set("file", new File(["x"], "staff.pdf"));

    const state = await previewPersonnelImportAction({ ok: false }, data);

    expect(state.ok).toBe(false);
    expect(state.error).toContain("CSV");
    expect(previewMock).not.toHaveBeenCalled();
  });

  it("routes the submitted step to import instead of preview", async () => {
    const data = new FormData();
    data.set("file", csvFile());
    data.set("step", "import");
    data.set("correction_4", "0012345679");

    const state = await personnelImportAction({ ok: false }, data);

    expect(state.outcome?.inserted).toBe(2);
    expect(importMock).toHaveBeenCalledWith(
      editorUser,
      expect.objectContaining({ corrections: { "4": "0012345679" } }),
      "127.0.0.1"
    );
    expect(previewMock).not.toHaveBeenCalled();
  });
});
