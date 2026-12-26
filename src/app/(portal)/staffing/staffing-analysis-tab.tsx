"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  Scale,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import type { RoleType } from "@/core/domain-constants";
import {
  buildStaffingAnalytics,
  type AnalyticsBucket,
  type SurplusSlotItem,
} from "@/modules/staffing/analytics";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import { PoolBadge } from "./match-dialog";

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

function signedHoursFa(val: number): string {
  if (val > 0) return `+${numberFa.format(val)} ساعت`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))} ساعت`;
  return "۰ ساعت";
}

function BucketBars({
  items,
  tone = "rose",
  onSelect,
  emptyLabel = "موردی ثبت نشده است.",
}: {
  items: readonly AnalyticsBucket[];
  tone?: "rose" | "sky" | "emerald" | "amber" | "violet";
  onSelect?: (key: string) => void;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-slate-400">{emptyLabel}</p>;
  }
  const max = Math.max(...items.map((i) => i.hours), 1);
  const barColors: Record<typeof tone, string> = {
    rose: "bg-rose-500/80",
    sky: "bg-sky-600/80",
    emerald: "bg-emerald-500/80",
    amber: "bg-amber-500/80",
    violet: "bg-violet-500/80",
  };

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const widthPct = Math.max(2, Math.round((item.hours / max) * 100));
        const content = (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{item.label}</span>
              <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-600">
                <strong className="text-slate-900">{hoursFa(item.hours)}</strong>
                {" · "}
                {numberFa.format(item.rows)} ردیف ({numberFa.format(item.sharePercent)}٪)
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={`h-full rounded-full transition-all ${barColors[tone]}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </>
        );

        return (
          <li key={item.key}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(item.key)}
                className="w-full rounded-xl p-1.5 text-start transition-colors hover:bg-white/60"
              >
                {content}
              </button>
            ) : (
              <div className="p-1">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface StaffingAnalysisTabProps {
  openSlots: readonly OpenSlotItem[];
  surplusSlots: readonly SurplusSlotItem[];
  candidates: readonly StaffCandidateItem[];
  mode: StaffingBalanceMode;
  onJumpToSlots: (filters: {
    unitType?: "school" | "admin_unit" | "all";
    educationLevel?: string;
    gender?: string;
    role?: RoleType | "";
    disciplineId?: string;
    onlyUnmatched?: boolean;
    search?: string;
  }) => void;
  onJumpToCandidates: (filters: {
    poolFilter?: "all" | "any_pool" | "manual_pool" | "auto_pool" | "non_pool";
    capacity?: "available" | "all" | "has_draft";
    includeInactive?: boolean;
  }) => void;
}

/** Categorized visual analytics for shortages, surpluses, overlaps, and workforce alerts. */
export function StaffingAnalysisTab({
  openSlots,
  surplusSlots,
  candidates,
  mode,
  onJumpToSlots,
  onJumpToCandidates,
}: StaffingAnalysisTabProps) {
  const effectiveMode: StaffingBalanceMode =
    mode === "draft_only" ? "simulated" : mode;

  const analytics = useMemo(
    () =>
      buildStaffingAnalytics({
        openSlots,
        surplusSlots,
        candidates,
        mode: effectiveMode,
      }),
    [openSlots, surplusSlots, candidates, effectiveMode]
  );

  const { totals, shortage, surplus, overlaps, workforce } = analytics;
  const maxLoadPeople = Math.max(
    ...workforce.loadBuckets.map((b) => b.people),
    1
  );

  return (
    <section aria-label="تحلیل و دسته‌بندی ابلاغ‌ها" className="space-y-4">
      {/* Top Executive Comparison */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>جمع کمبودها ({effectiveMode === "official" ? "رسمی" : "پس از پیش‌نویس"})</span>
            <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-rose-700">
            {hoursFa(totals.totalShortageHours)}
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            مدارس: {hoursFa(totals.schoolShortageHours)} ({numberFa.format(totals.schoolShortageRows)} ردیف)
            {" · "}
            اداری: {hoursFa(totals.adminShortageHours)} ({numberFa.format(totals.adminShortageRows)} ردیف)
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>جمع مازادها</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-emerald-700">
            {hoursFa(totals.totalSurplusHours)}
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            مدارس: {hoursFa(totals.schoolSurplusHours)} ({numberFa.format(totals.schoolSurplusRows)} ردیف)
            {" · "}
            اداری/استخر: {hoursFa(totals.adminSurplusHours)} ({numberFa.format(totals.adminSurplusRows)} ردیف)
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>هم‌پوشانی دقیق (هم‌رشته)</span>
            <ArrowLeftRight className="h-4 w-4 text-sky-700" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-sky-800">
            {hoursFa(totals.totalMatchableHours)}
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            تراز خالص منطقه:{" "}
            <span dir="ltr" className="inline-block font-semibold text-slate-900">
              {signedHoursFa(totals.netHours)}
            </span>
          </p>
        </div>
      </div>

      {/* Section 1: Shortage Breakdown */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
          دسته‌بندی کمبود مدارس
          <span className="text-xs font-normal text-slate-500">
            (برای مشاهده فهرست هر دسته، روی ردیف آن کلیک کنید)
          </span>
        </h2>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="glass-panel space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-semibold text-slate-800">
              بر اساس موضوع شغلی
            </h3>
            <BucketBars
              items={shortage.byTheme}
              tone="rose"
              onSelect={(key) => {
                if (key === "principal" || key === "vice_principal" || key === "counselor" || key === "admin_staff") {
                  onJumpToSlots({ unitType: "school", role: key });
                } else if (key === "parvareshi") {
                  onJumpToSlots({ unitType: "school", role: "parvareshi_trainer" });
                } else if (key === "services") {
                  onJumpToSlots({ unitType: "school", search: "خدمات" });
                } else if (key === "health") {
                  onJumpToSlots({ unitType: "school", search: "بهداشت" });
                } else {
                  onJumpToSlots({ unitType: "school", role: "teacher" });
                }
              }}
            />
          </div>

          <div className="glass-panel space-y-4 rounded-2xl p-4">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-800">
                بر اساس دوره تحصیلی
              </h3>
              <BucketBars
                items={shortage.byEducationLevel}
                tone="sky"
                onSelect={(key) =>
                  onJumpToSlots({
                    unitType: "school",
                    educationLevel: key === "__unknown__" ? "" : key,
                  })
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  بر اساس جنسیت مدرسه
                </h3>
                <BucketBars
                  items={shortage.byGender}
                  tone="violet"
                  onSelect={(key) =>
                    onJumpToSlots({
                      unitType: "school",
                      gender: key === "__unknown__" ? "" : key,
                    })
                  }
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  عمق کمبود و وضعیت کاندیدا
                </h3>
                <BucketBars items={shortage.byDepth} tone="amber" />
                <div className="border-t border-slate-100 pt-2">
                  <BucketBars
                    items={shortage.byMatchability}
                    tone="emerald"
                    onSelect={(key) =>
                      onJumpToSlots({
                        unitType: "school",
                        onlyUnmatched: key === "unmatched",
                      })
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="glass-panel space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-semibold text-slate-800">
              رشته‌ها و سمت‌های با بیشترین کمبود در مدارس
            </h3>
            {shortage.topDisciplines.length === 0 ? (
              <p className="text-xs text-slate-400">کمبودی ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                      <th className="py-1.5 text-start font-medium">عنوان</th>
                      <th className="py-1.5 text-start font-medium">نقش</th>
                      <th className="py-1.5 text-start font-medium">ردیف</th>
                      <th className="py-1.5 text-start font-medium">کسری</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shortage.topDisciplines.map((row) => (
                      <tr key={row.key} className="hover:bg-white/50">
                        <td className="py-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToSlots({
                                unitType: "school",
                                role: row.roleType,
                                disciplineId: row.teachingDisciplineId ?? "",
                              })
                            }
                            className="font-medium text-sky-800 hover:underline"
                          >
                            {row.label}
                          </button>
                        </td>
                        <td className="py-1.5 text-slate-500">{row.sublabel}</td>
                        <td className="py-1.5 text-slate-600">{numberFa.format(row.rows)}</td>
                        <td className="whitespace-nowrap py-1.5 font-semibold text-rose-700">
                          {hoursFa(row.hours)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="glass-panel space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-semibold text-slate-800">
              مدارس با بیشترین کمبود
            </h3>
            {shortage.topSchools.length === 0 ? (
              <p className="text-xs text-slate-400">مدرسه‌ای دارای کمبود نیست.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {shortage.topSchools.map((unit) => (
                  <li key={unit.orgUnitId} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link
                        href={`/org-units/${unit.orgUnitId}`}
                        className="font-medium text-sky-800 hover:underline"
                      >
                        {unit.unitName}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {[unit.educationLevel, unit.genderType].filter(Boolean).join(" · ") || "—"}
                        {" · "}
                        {numberFa.format(unit.rows)} ردیف
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200/70">
                      {hoursFa(unit.hours)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {shortage.adminUnits.length > 0 ? (
              <div className="border-t border-slate-100 pt-3">
                <h4 className="mb-2 text-[11px] font-semibold text-slate-600">
                  کمبود مراکز وابسته و اداری ({hoursFa(totals.adminShortageHours)})
                </h4>
                <ul className="space-y-1.5 text-xs">
                  {shortage.adminUnits.map((unit) => (
                    <li key={unit.orgUnitId} className="flex items-center justify-between gap-2">
                      <Link
                        href={`/org-units/${unit.orgUnitId}`}
                        className="truncate text-sky-800 hover:underline"
                      >
                        {unit.unitName}
                      </Link>
                      <span className="shrink-0 whitespace-nowrap text-rose-700">
                        {hoursFa(unit.hours)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Section 2: Surplus Breakdown */}
      <div className="space-y-3">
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
                      {unit.unitSubtype ?? "واحد اداری"} · {numberFa.format(unit.rows)} ردیف · موظف:{" "}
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
                منشأ مازاد مدارس ({hoursFa(totals.schoolSurplusHours)})
              </h3>
              <BucketBars items={surplus.schoolByOrigin} tone="emerald" />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-800">
                  بر اساس نقش
                </h4>
                <BucketBars items={surplus.schoolByRole} tone="emerald" />
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-800">
                  بر اساس دوره
                </h4>
                <BucketBars items={surplus.schoolByEducationLevel} tone="sky" />
              </div>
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
      </div>

      {/* Section 3: Same-Discipline Overlap */}
      <div className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Scale className="h-4 w-4 text-sky-700" aria-hidden="true" />
            هم‌پوشانی قابل جابه‌جایی (دقیقاً هم‌رشته)
          </h2>
          <span className="text-xs text-slate-500">
            جمع قابل پوشش هم‌رشته: <strong className="text-sky-800">{hoursFa(totals.totalMatchableHours)}</strong>
          </span>
        </div>

        {overlaps.length === 0 ? (
          <p className="text-xs text-slate-500">
            در حالت فعلی، هم‌پوشانی دقیقی بین رشته‌های دارای کسری مدارس و مازادها وجود ندارد.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                  <th className="py-2 text-start font-medium">نقش / رشته</th>
                  <th className="py-2 text-start font-medium">کسری مدارس</th>
                  <th className="py-2 text-start font-medium">مازاد مدارس</th>
                  <th className="py-2 text-start font-medium">مازاد اداری</th>
                  <th className="py-2 text-start font-medium">قابل پوشش</th>
                  <th className="py-2 text-start font-medium">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overlaps.map((row) => (
                  <tr key={row.key} className="hover:bg-white/50">
                    <td className="py-2 font-medium text-slate-900">{row.label}</td>
                    <td className="whitespace-nowrap py-2 text-rose-700">
                      {hoursFa(row.schoolShortageHours)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-emerald-700">
                      {hoursFa(row.schoolSurplusHours)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-violet-700">
                      {hoursFa(row.adminSurplusHours)}
                    </td>
                    <td className="whitespace-nowrap py-2 font-semibold text-sky-800">
                      {hoursFa(row.matchableHours)}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToSlots({
                            unitType: "school",
                            role: row.roleType,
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
      </div>

      {/* Section 4: Workforce Load & Status Quality Alerts */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-sky-700" aria-hidden="true" />
              توزیع بار کاری موظف پرسنل ({numberFa.format(workforce.assignedPeopleCount)} نفر)
            </h2>
            <button
              type="button"
              onClick={() =>
                onJumpToCandidates({
                  poolFilter: "all",
                  capacity: "available",
                })
              }
              className="text-[11px] font-medium text-sky-800 hover:underline"
            >
              نمایش نیروهای آزاد
            </button>
          </div>
          <ul className="space-y-2.5">
            {workforce.loadBuckets.map((bucket) => {
              const widthPct =
                bucket.people > 0
                  ? Math.max(2, Math.round((bucket.people / maxLoadPeople) * 100))
                  : 0;
              const barColor =
                bucket.key === "under_24"
                  ? "bg-emerald-500/80"
                  : bucket.key === "over_36"
                    ? "bg-rose-500/80"
                    : bucket.key === "non_obligated_only"
                      ? "bg-amber-500/80"
                      : "bg-sky-600/80";
              return (
                <li key={bucket.key} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800">{bucket.label}</span>
                    <span className="whitespace-nowrap text-[11px] text-slate-600">
                      <strong className="text-slate-900">
                        {numberFa.format(bucket.people)} نفر
                      </strong>
                      {" · "}موظف {numberFa.format(bucket.obligatedHours)} · غیرموظف{" "}
                      {numberFa.format(bucket.nonObligatedHours)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              هشدارهای وضعیت حضور و ترکیب ساعات
            </h2>
            {workforce.statusFlags.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  onJumpToCandidates({
                    poolFilter: "all",
                    capacity: "all",
                    includeInactive: true,
                  })
                }
                className="text-[11px] font-medium text-sky-800 hover:underline"
              >
                نمایش غیرشاغل و مرخصی
              </button>
            ) : null}
          </div>

          {workforce.statusFlags.length === 0 ? (
            <p className="text-xs text-emerald-700">
              همه ابلاغ‌های بررسی‌شده متعلق به نیروهای شاغل و فعال است.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {workforce.statusFlags.map((flag) => (
                <li key={flag.key} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium text-slate-800">{flag.label}</span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/70">
                    {numberFa.format(flag.people)} نفر · {hoursFa(flag.hours)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs">
            <div className="rounded-xl bg-white/60 p-2.5 ring-1 ring-white/70">
              <p className="flex items-center gap-1 text-[11px] text-slate-500">
                <BarChart3 className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
                ساعات مدارس
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                موظف: {numberFa.format(totals.schoolObligatedHours)}
              </p>
              <p className="text-[11px] text-slate-600">
                غیرموظف: {numberFa.format(totals.schoolNonObligatedHours)}
              </p>
            </div>
            <div className="rounded-xl bg-white/60 p-2.5 ring-1 ring-white/70">
              <p className="flex items-center gap-1 text-[11px] text-slate-500">
                <Building2 className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                ساعات واحدهای اداری
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                موظف: {numberFa.format(totals.adminObligatedHours)}
              </p>
              <p className="text-[11px] text-slate-600">
                غیرموظف: {numberFa.format(totals.adminNonObligatedHours)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
