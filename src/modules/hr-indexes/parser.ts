import { read as readWorkbook, utils as xlsxUtils } from "@e965/xlsx";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import { ValidationError } from "@/core/rbac/permissions";
import {
  hrIndexImportRowSchema,
  inferHrIndexUnitFromTitle,
  type HrIndexImportRow,
} from "./validators";

export const HR_INDEX_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const HR_INDEX_FILE_EXTENSIONS = [".json", ".xlsx", ".xls", ".csv"] as const;

export function hasHrIndexFileExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return HR_INDEX_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function parseNumberCell(raw: unknown): number {
  if (raw === undefined || raw === null || raw === "") return 0;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      throw new ValidationError("مقدار عددی در فایل شاخص معتبر نیست.");
    }
    return raw;
  }
  const cleaned = normalizeDigits(String(raw))
    .replace(/,/g, "")
    .replace(/٬/g, "")
    .trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) {
    throw new ValidationError(`مقدار عددی «${String(raw).slice(0, 32)}» معتبر نیست.`);
  }
  return parsed;
}

function normalizeHeader(raw: string): string {
  return normalizePersianText(raw).replace(/\s+/g, " ").toLowerCase();
}

function findColumnValue(
  record: Record<string, unknown>,
  matchers: readonly string[]
): unknown {
  for (const [key, value] of Object.entries(record)) {
    const normKey = normalizeHeader(key);
    if (matchers.some((m) => normKey === m || normKey.includes(m))) {
      return value;
    }
  }
  return undefined;
}

function parseUnit(raw: unknown, title: string): "person" | "hour" {
  const text = normalizePersianText(String(raw ?? "")).toLowerCase();
  if (text === "hour" || text.includes("ساعت")) return "hour";
  if (text === "person" || text.includes("نفر")) return "person";
  return inferHrIndexUnitFromTitle(title);
}

/**
 * Parse HR index rows from `.json` (array or `{ rows: [...] }`) or `.xlsx`/`.xls`/`.csv`.
 * Preserves ALL rows including those with zero allocated/used values.
 */
export function parseHrIndexUpload(
  buffer: Buffer,
  filename: string
): { rows: HrIndexImportRow[]; districtCode: string | null; districtName: string | null } {
  if (buffer.length > HR_INDEX_FILE_MAX_BYTES) {
    throw new ValidationError("حجم فایل بیشتر از ۵ مگابایت است.");
  }

  const lower = filename.toLowerCase();
  let rawObjects: Array<Record<string, unknown>> = [];

  if (lower.endsWith(".json")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(buffer.toString("utf8"));
    } catch {
      throw new ValidationError("ساختار فایل JSON معتبر نیست.");
    }
    const candidate = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as { rows?: unknown }).rows)
        ? (parsed as { rows: unknown[] }).rows
        : null;
    if (!candidate) {
      throw new ValidationError("فایل JSON باید آرایه‌ای از ردیف‌ها یا دارای فیلد rows باشد.");
    }
    rawObjects = candidate.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item)
    );
  } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) {
    const workbook = readWorkbook(buffer, { type: "buffer", sheetRows: 20_000 });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      throw new ValidationError("فایل صفحه‌گسترده هیچ برگه‌ای ندارد.");
    }
    rawObjects = xlsxUtils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets[firstSheet],
      { defval: "" }
    );
  } else {
    throw new ValidationError("فرمت فایل پشتیبانی نمی‌شود. فقط JSON، XLSX، XLS یا CSV مجاز است.");
  }

  const rows: HrIndexImportRow[] = [];
  for (const obj of rawObjects) {
    const titleRaw =
      obj.title ?? findColumnValue(obj, ["عنوان شاخص", "شاخص"]);
    const title = normalizePersianText(String(titleRaw ?? ""));
    // Skip summary/footer or empty rows.
    if (!title || title === "جمع" || title === "مجموع") continue;

    const rowNumRaw = obj.rowNumber ?? findColumnValue(obj, ["ردیف"]);
    const districtCodeRaw =
      obj.districtCode ?? findColumnValue(obj, ["کد منطقه", "کد"]);
    const districtNameRaw =
      obj.districtName ?? findColumnValue(obj, ["نام منطقه", "منطقه", "واحد"]);
    const unitRaw = obj.unit ?? findColumnValue(obj, ["واحد سنجش"]);
    const allocatedRaw =
      obj.allocatedValue ??
      findColumnValue(obj, ["مقدار مصوب", "مقدار", "سقف شاخص"]);
    const usedRaw =
      obj.usedValue ??
      findColumnValue(obj, ["توزیع/استفاده شده", "استفاده شده", "توزیع"]);
    const changeRaw =
      obj.changeRequestValue ?? findColumnValue(obj, ["درخواست تغییر"]);
    const notesRaw = obj.notes ?? findColumnValue(obj, ["یادداشت", "توضیحات"]);

    const parsedRow = hrIndexImportRowSchema.safeParse({
      rowNumber: rowNumRaw === "" ? null : rowNumRaw,
      districtCode: districtCodeRaw ? String(districtCodeRaw) : null,
      districtName: districtNameRaw ? String(districtNameRaw) : null,
      title,
      unit: parseUnit(unitRaw, title),
      allocatedValue: parseNumberCell(allocatedRaw),
      usedValue: parseNumberCell(usedRaw),
      changeRequestValue: parseNumberCell(changeRaw),
      notes: notesRaw ? String(notesRaw) : null,
    });

    if (!parsedRow.success) {
      throw new ValidationError(
        `خطا در ردیف «${title}»: ${parsedRow.error.issues[0]?.message ?? "مقدار نامعتبر"}`
      );
    }
    rows.push(parsedRow.data);
  }

  if (rows.length === 0) {
    throw new ValidationError("هیچ ردیف شاخص معتبری در فایل پیدا نشد.");
  }

  return {
    rows,
    districtCode: rows[0]?.districtCode ?? null,
    districtName: rows[0]?.districtName ?? null,
  };
}
