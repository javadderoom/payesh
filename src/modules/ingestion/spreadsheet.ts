import { read as readWorkbook, utils as xlsxUtils } from "@e965/xlsx";
import { ValidationError } from "@/core/rbac/permissions";

/** Extensions accepted by the personnel import screen. */
export const IMPORT_FILE_EXTENSIONS = [".csv", ".xls", ".xlsx"] as const;

export const IMPORT_FILE_MAX_BYTES = 10 * 1024 * 1024;

export function hasImportExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return IMPORT_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

export function assertImportFileSize(size: number): void {
  if (size > IMPORT_FILE_MAX_BYTES) {
    throw new ValidationError("حجم فایل بیشتر از ۱۰ مگابایت است.");
  }
}

/**
 * CSV text from an uploaded file. Legacy `.xls` and `.xlsx` go through SheetJS
 * (first sheet); CSV is decoded as UTF-8 and falls back to Windows-1256, the
 * code page Excel uses for Persian on Windows.
 */
export function spreadsheetToCsv(buffer: Buffer, filename: string): string {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".csv")) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder("windows-1256").decode(buffer);
    }
  }

  const workbook = readWorkbook(buffer, { type: "buffer", sheetRows: 20_000 });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new ValidationError("فایل اکسل هیچ برگه‌ای ندارد.");
  }
  return xlsxUtils.sheet_to_csv(workbook.Sheets[sheetName], {
    blankrows: false,
  });
}
