"use client";

import { ClientPagination } from "@/components/ui/pagination-controls";
import type { DatasetKey } from "@/modules/reporting/datasets";
import type { ReportResult } from "@/modules/reporting/query-engine";
import { formatCellValue } from "./report-shared";

export function ReportResultsTable({
  result,
  activeDatasetKey,
  onPaginate,
}: {
  result: ReportResult | null;
  activeDatasetKey: DatasetKey;
  onPaginate: (page: number, pageSize: number) => void;
}) {
  return (
    <section aria-label="نتایج گزارش" className="space-y-3">
      {!result ? (
        <p className="glass-panel rounded-2xl border-dashed p-8 text-center text-sm text-slate-500">
          مجموعه داده، ستون‌ها و فیلترها را تنظیم کنید و روی «اجرای گزارش» بزنید.
        </p>
      ) : (
        <>
          {result.dataset !== activeDatasetKey ? (
            <p className="rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/80">
              نتایج نمایش‌داده‌شده مربوط به «{result.title}» است؛ برای به‌روزرسانی جدول با مجموعه داده انتخابی جدید، روی «اجرای گزارش» بزنید.
            </p>
          ) : null}
          <div className="glass-panel glass-panel-strong overflow-x-auto rounded-2xl">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200/70 text-xs text-slate-600">
                  {result.columns.map((col) => (
                    <th
                      key={col.key}
                      className="whitespace-nowrap px-3 py-2.5 font-semibold"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {result.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={result.columns.length}
                      className="py-8 text-center text-xs text-slate-500"
                    >
                      هیچ ردیفی مطابق فیلترهای انتخابی پیدا نشد.
                    </td>
                  </tr>
                ) : (
                  result.rows.map((row, idx) => (
                    <tr key={idx}>
                      {result.columns.map((col) => (
                        <td
                          key={col.key}
                          className="whitespace-nowrap px-3 py-2 text-xs text-slate-800"
                        >
                          {col.type === "number" ||
                          col.key.includes("code") ||
                          col.key === "phone" ||
                          col.key === "mobile" ||
                          col.key === "postal_code" ? (
                            <span dir="ltr" className="inline-block">
                              {formatCellValue(row[col.key], col.type)}
                            </span>
                          ) : (
                            formatCellValue(row[col.key], col.type)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <ClientPagination
            page={result.page}
            totalItems={result.total}
            pageSize={result.pageSize}
            pageSizeOptions={[20, 50, 100, 200]}
            onPageChange={(nextPage) => onPaginate(nextPage, result.pageSize)}
            onPageSizeChange={(nextSize) => onPaginate(1, nextSize)}
          />
        </>
      )}
    </section>
  );
}
