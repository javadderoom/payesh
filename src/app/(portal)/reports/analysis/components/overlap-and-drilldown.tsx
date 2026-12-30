"use client";

import Link from "next/link";
import { Scale } from "lucide-react";
import { FormDialog } from "@/components/ui/form-dialog";
import type { OverlapRow } from "@/modules/staffing/analytics";
import { hoursFa, type DrilldownState } from "./analysis-shared";

export function OverlapTable({
  overlaps,
  totalMatchableHours,
  onOpenDrilldown,
  onJumpToSlots,
}: {
  overlaps: OverlapRow[];
  totalMatchableHours: number;
  onOpenDrilldown: (
    overlap: OverlapRow,
    kind: "shortage" | "surplus",
    unitType: "school" | "admin_unit"
  ) => void;
  onJumpToSlots: (filters: Record<string, string | boolean | undefined>) => void;
}) {
  return (
    <section className="glass-panel space-y-3 rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Scale className="h-4 w-4 text-sky-700" aria-hidden="true" />
          هم‌پوشانی قابل جابه‌جایی (دقیقاً هم‌رشته)
        </h2>
        <span className="text-xs text-slate-500">
          جمع قابل پوشش هم‌رشته:{" "}
          <strong className="text-sky-800">
            {hoursFa(totalMatchableHours)}
          </strong>
        </span>
      </div>

      {overlaps.length === 0 ? (
        <p className="text-xs text-slate-500">
          در حالت فعلی، هم‌پوشانی دقیقی بین رشته‌های دارای کسری مدارس و مازادها وجود ندارد.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                <th className="px-2 py-2 text-start font-medium">نقش / رشته</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">کسری مدارس</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">مازاد مدارس</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">مازاد اداری</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">قابل پوشش</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">اقدام</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overlaps.map((row) => (
                <tr key={row.key}>
                  <td className="px-2 py-2 font-medium text-slate-900">{row.label}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-rose-700">
                    {row.schoolShortageHours > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenDrilldown(row, "shortage", "school")}
                        className="font-medium text-rose-700 underline decoration-rose-300 underline-offset-2 hover:text-rose-900"
                      >
                        {hoursFa(row.schoolShortageHours)}
                      </button>
                    ) : (
                      hoursFa(0)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-emerald-700">
                    {row.schoolSurplusHours > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenDrilldown(row, "surplus", "school")}
                        className="font-medium text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900"
                      >
                        {hoursFa(row.schoolSurplusHours)}
                      </button>
                    ) : (
                      hoursFa(0)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-violet-700">
                    {row.adminSurplusHours > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenDrilldown(row, "surplus", "admin_unit")}
                        className="font-medium text-violet-700 underline decoration-violet-300 underline-offset-2 hover:text-violet-900"
                      >
                        {hoursFa(row.adminSurplusHours)}
                      </button>
                    ) : (
                      hoursFa(0)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 font-semibold text-sky-800">
                    {hoursFa(row.matchableHours)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToSlots({
                          unitType: "school",
                          role:
                            row.teachingTrack === "honaramooz" ||
                            row.teachingTrack === "ostadkar"
                              ? `track:${row.teachingTrack}`
                              : row.roleType,
                          disciplineId: row.teachingDisciplineId ?? "",
                        })
                      }
                      className="whitespace-nowrap text-xs font-medium text-sky-800 hover:underline"
                    >
                      مشاهده جای خالی
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function OverlapDrilldownDialog({
  drilldown,
  onClose,
}: {
  drilldown: DrilldownState | null;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={Boolean(drilldown)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={drilldown?.title ?? "جزئیات واحدها"}
      size="lg"
    >
      {drilldown && drilldown.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                <th className="px-2 py-2 text-start font-medium">واحد سازمانی</th>
                <th className="px-2 py-2 text-start font-medium">نقش / رشته</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">نیاز</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">ابلاغ‌شده</th>
                <th className="whitespace-nowrap px-2 py-2 text-start font-medium">
                  {drilldown.kind === "shortage" ? "کسری" : "مازاد"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drilldown.rows.map((item) => (
                <tr key={item.key}>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/org-units/${item.orgUnitId}`}
                        className="font-medium text-sky-800 hover:underline"
                      >
                        {item.unitName}
                      </Link>
                      <span
                        dir="ltr"
                        className="inline-block text-[10px] text-slate-400"
                      >
                        {item.unitCode}
                      </span>
                      {item.governanceType && /غیردولتی/.test(item.governanceType) ? (
                        <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/70">
                          غیردولتی
                        </span>
                      ) : null}
                      {item.studentCount !== undefined ? (
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                          {new Intl.NumberFormat("fa-IR").format(item.studentCount)} دانش‌آموز
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-slate-600">
                    {item.disciplineName
                      ? `${item.roleLabel} · ${item.disciplineName}`
                      : item.roleLabel}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-slate-700">
                    {hoursFa(item.requiredHours)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-slate-700">
                    {hoursFa(item.assignedHours)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-2 py-2 font-semibold ${
                      drilldown.kind === "shortage"
                        ? "text-rose-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {hoursFa(item.diffHours)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-4 text-center text-xs text-slate-500">
          واحدی برای نمایش پیدا نشد.
        </p>
      )}
    </FormDialog>
  );
}
