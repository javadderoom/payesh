import { utils, write } from "@e965/xlsx";
import { describe, expect, it } from "vitest";
import {
  assertImportFileSize,
  hasImportExtension,
  spreadsheetToCsv,
} from "@/modules/ingestion/spreadsheet";

function workbookBuffer(bookType: "xlsx" | "xls"): Buffer {
  const sheet = utils.aoa_to_sheet([
    ["نام", "کد ملی"],
    ["علی", "0012345679"],
  ]);
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, "داده");
  return write(workbook, { type: "buffer", bookType }) as Buffer;
}

describe("spreadsheetToCsv", () => {
  it("keeps a UTF-8 CSV upload as text", () => {
    const csv = spreadsheetToCsv(
      Buffer.from("نام,کد ملی\nعلی,0012345679", "utf8"),
      "staff.csv"
    );
    expect(csv).toContain("علی");
    expect(csv).toContain("0012345679");
  });

  it("falls back to Windows-1256 for a CSV Excel wrote in the old code page", () => {
    // "سلام" in windows-1256: س D3، ل E1، ا C7، م E3
    const buffer = Buffer.from([0xd3, 0xe1, 0xc7, 0xe3]);
    expect(spreadsheetToCsv(buffer, "staff.csv")).toBe("سلام");
  });

  it("reads the first sheet of a modern xlsx file", () => {
    const csv = spreadsheetToCsv(workbookBuffer("xlsx"), "staff.xlsx");
    expect(csv).toContain("علی");
    expect(csv).toContain("0012345679");
  });

  it("reads the first sheet of a legacy xls file", () => {
    const csv = spreadsheetToCsv(workbookBuffer("xls"), "staff.xls");
    expect(csv).toContain("علی");
    expect(csv).toContain("0012345679");
  });

  it("knows which extensions the import accepts", () => {
    expect(hasImportExtension("a.CSV")).toBe(true);
    expect(hasImportExtension("a.xls")).toBe(true);
    expect(hasImportExtension("a.xlsx")).toBe(true);
    expect(hasImportExtension("a.pdf")).toBe(false);
  });

  it("rejects a file above the size limit", () => {
    expect(() => assertImportFileSize(11 * 1024 * 1024)).toThrow(
      "حجم فایل بیشتر از ۱۰ مگابایت است."
    );
    expect(() => assertImportFileSize(1024)).not.toThrow();
  });
});
