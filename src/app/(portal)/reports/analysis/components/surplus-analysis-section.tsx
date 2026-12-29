"use client";

import Link from "next/link";
import { Building2, TrendingUp } from "lucide-react";
import { PoolBadge } from "@/components/staffing/match-badges";
import type { StaffingAnalytics } from "@/modules/staffing/analytics";
import { hoursFa, numberFa } from "./analysis-shared";
import { BucketBars } from "./bucket-bars";

export function SurplusAnalysisSection({
  surplus,
  schoolSurplusHours,
  onJumpToCandidates,
}: {
  surplus: StaffingAnalytics["surplus"];
  schoolSurplusHours: number;
  onJumpToCandidates: (filters: Record<string, string | boolean | undefined>) => void;
}) {
  return (
    <section aria-label="دسته‌بندی مازادها" className="space-y-3">
      <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        دسته‌بندی مازادها (واحدهای اداری، استخرها و مدارس)
      </h2>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Building2 className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
              مازاد واحدهای اداری و استخرها
            </h3>
            <button
              type="button"
              onClick={() =>
                onJumpToCandidates({ poolFilter: "any_pool", capacity: "all" })
              }
              className="text-[11px] font-medium text-sky-800 hover:underline"
            >
              مشاهده همه نیروهای استخر
            </button>
          </div>
          {surplus.adminByUnit.length === 0 ? (
            <p className="text-xs text-slate-400">مازاد اداری ثبت نشده است.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {surplus.adminByUnit.map((unit) => (
                <li key={unit.orgUnitId} className="space-y-1 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/org-units/${unit.orgUnitId}`}
                        className="font-semibold text-sky-800 hover:underline"
                      >
                        {unit.unitName}
                      </Link>
                      <PoolBadge source={unit.poolSource} />
                      {unit.hasNoNeed ? (
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 ring-1 ring-slate-200/70">
                          بدون نیاز ثبت‌شده
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-violet-200/70">
                      {hoursFa(unit.hours)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {unit.unitSubtype ?? "واحد اداری"} ·{" "}
                    {numberFa.format(unit.rows)} ردیف · موظف:{" "}
                    {numberFa.format(unit.obligatedHours)} / غیرموظف:{" "}
                    {numberFa.format(unit.nonObligatedHours)}
                    {" · "}
                    <Link
                      href={`/org-units/${unit.orgUnitId}/edit`}
                      className="text-sky-700 hover:underline"
                    >
                      تغییر وضعیت استخر
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-panel space-y-4 rounded-2xl p-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800">
              منشأ مازاد مدارس ({hoursFa(schoolSurplusHours)})
            </h3>
            <BucketBars items={surplus.schoolByOrigin} tone="emerald" />
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h4 className="text-xs font-semibold text-slate-800">
              بر اساس نقش
            </h4>
            <BucketBars items={surplus.schoolByRole} tone="emerald" />
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h4 className="text-xs font-semibold text-slate-800">
              بر اساس دوره
            </h4>
            <BucketBars items={surplus.schoolByEducationLevel} tone="sky" />
          </div>

          {surplus.schoolTopDisciplines.length > 0 ? (
            <div className="border-t border-slate-100 pt-3">
              <h4 className="mb-2 text-xs font-semibold text-slate-800">
                رشته‌های دارای مازاد در مدارس
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {surplus.schoolTopDisciplines.map((row) => (
                  <span
                    key={row.key}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200/70"
                  >
                    <span>{row.label}</span>
                    <span className="text-emerald-600">{hoursFa(row.hours)}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
