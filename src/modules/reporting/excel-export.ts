import { Workbook } from "@cj-tech-master/excelts";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { formatJalaliDate, todayInTehran } from "@/core/jalali";
import { requirePermission } from "@/core/rbac/permissions";
import { executeReport, type ReportQuerySpec } from "./query-engine";

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;
const EXCEL_EXPORT_MAX_ROWS = 5000;

/**
 * Neutralize spreadsheet formula injection payloads (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * by prepending `'`, while preserving genuine numeric JS numbers.
 */
export function neutralizeExcelCell(value: unknown): unknown {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "bigint") return value;
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (value instanceof Date) return formatJalaliDate(value);

  const normalized = Array.isArray(value)
    ? value.map((item) => String(item ?? "")).join("، ")
    : String(value);

  if (FORMULA_INJECTION_PREFIX_RE.test(normalized)) {
    return `'${normalized}`;
  }
  return normalized;
}

/** Execute a permitted report query and render a formula-safe, RTL `.xlsx` workbook buffer. */
export async function exportReportToExcelBuffer(
  actor: SessionUser | null | undefined,
  spec: ReportQuerySpec,
  ipAddress?: string
): Promise<{ buffer: Buffer; filename: string; rowCount: number }> {
  requirePermission(actor, "reports:export");

  const result = await executeReport(
    actor,
    {
      ...spec,
      page: 1,
      pageSize: EXCEL_EXPORT_MAX_ROWS,
    },
    ipAddress,
    { maxPageSize: EXCEL_EXPORT_MAX_ROWS, skipAudit: true, skipCount: true }
  );

  const workbook = new Workbook();
  workbook.creator = "پایش";
  workbook.created = new Date();

  const sheetTitle = result.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "گزارش";
  const worksheet = workbook.addWorksheet(sheetTitle, {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });

  const maxLengths = new Map<string, number>();
  for (const col of result.columns) {
    maxLengths.set(col.key, col.label.length);
  }

  // Neutralize cell payloads once while tracking column widths.
  const safeRows: Array<Record<string, unknown>> = result.rows.map((row) => {
    const safeRow: Record<string, unknown> = {};
    for (const col of result.columns) {
      const safeVal = neutralizeExcelCell(row[col.key]);
      safeRow[col.key] = safeVal;
      const len = String(safeVal ?? "").length;
      if (len > (maxLengths.get(col.key) ?? 0)) {
        maxLengths.set(col.key, len);
      }
    }
    return safeRow;
  });

  worksheet.columns = result.columns.map((col) => ({
    header: String(neutralizeExcelCell(col.label)),
    key: col.key,
    width: Math.min(48, Math.max(14, (maxLengths.get(col.key) ?? col.label.length) + 4)),
  }));

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: "right", vertical: "middle" };
  headerRow.height = 24;

  for (const safeRow of safeRows) {
    const added = worksheet.addRow(safeRow);
    added.alignment = { horizontal: "right", vertical: "middle" };
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.isBuffer(rawBuffer)
    ? rawBuffer
    : Buffer.from(rawBuffer);

  const dateTag = formatJalaliDate(todayInTehran()).replace(/\//g, "-");
  const filename = `payesh-${result.dataset}-${dateTag}.xlsx`;

  await logAuditEvent({
    actorId: actor.id,
    action: "report.export",
    module: "reporting",
    metadata: {
      dataset: result.dataset,
      columns: result.columns.map((c) => c.key),
      rowCount: result.rows.length,
      filename,
    },
    ipAddress,
  });

  return { buffer, filename, rowCount: result.rows.length };
}
