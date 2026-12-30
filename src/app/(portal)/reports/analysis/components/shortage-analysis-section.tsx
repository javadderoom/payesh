"use client";

import Link from "next/link";
import { EyeOff, TrendingDown } from "lucide-react";
import type { StaffingAnalytics } from "@/modules/staffing/analytics";
import type { QuotaPressureRow } from "@/modules/staffing/hr-index-mapping";
import { hoursFa, numberFa } from "./analysis-shared";
import { BucketBars } from "./bucket-bars";

export function ShortageAnalysisSection({
  shortage,
  adminShortageHours,
  quotaPressureRows = [],
  onJumpToSlots,
  onHideDiscipline,
}: {
  shortage: StaffingAnalytics["shortage"];
  adminShortageHours: number;
  quotaPressureRows?: readonly QuotaPressureRow[];
  onJumpToSlots: (filters: Record<string, string | boolean | undefined>) => void;
  onHideDiscipline: (key: string) => void;
}) {
  const hintBadges = quotaPressureRows.filter(
    (h) => h.allocatedValue > 0 && h.quotaScope !== "non_obligated"
  );
  return (
    <section aria-label="دسته‌بندی کمبود مدارس" className="space-y-3">
      <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
        دسته‌بندی کمبود مدارس
        <span className="text-xs font-normal text-slate-500">
          (کلیک روی هر دسته، فهرست جای‌های خالی فیلترشده را باز می‌کند)
        </span>
      </h2>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <h3 className="text-xs font-semibold text-slate-800">
            بر اساس موضوع شغلی
          </h3>
          {hintBadges.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {hintBadges.map((h) => (
                <span
                  key={h.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${
                    h.effectiveRemaining <= 0
                      ? "bg-rose-50 text-rose-700 ring-rose-200/70"
                      : "bg-amber-50 text-amber-800 ring-amber-200/70"
                  }`}
                >
                  <span className="max-w-36 truncate">{h.title.split("(")[0]?.trim()}:</span>
                  <span>
                    مانده شاخص ({numberFa.format(h.effectiveRatio)}٪):{" "}
                    <span dir="ltr" className="inline-block">
                      {h.effectiveRemaining < 0
                        ? `−${numberFa.format(Math.abs(h.effectiveRemaining))}`
                        : numberFa.format(h.effectiveRemaining)}
                    </span>{" "}
                    {h.unit === "person" ? "نفر" : "ساعت"}
                  </span>
                </span>
              ))}
            </div>
          ) : null}
          <BucketBars
            items={shortage.byTheme}
            tone="rose"
            onSelect={(key) => {
              if (
                key === "principal" ||
                key === "vice_principal" ||
                key === "counselor" ||
                key === "admin_staff"
              ) {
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

        <div className="glass-panel space-y-3 rounded-2xl p-4">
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
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="glass-panel space-y-2.5 rounded-2xl p-4">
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

        <div className="glass-panel space-y-2.5 rounded-2xl p-4">
          <h3 className="text-xs font-semibold text-slate-800">عمق کمبود</h3>
          <BucketBars items={shortage.byDepth} tone="amber" />
        </div>

        <div className="glass-panel space-y-2.5 rounded-2xl p-4">
          <h3 className="text-xs font-semibold text-slate-800">
            وضعیت کاندیدای هم‌رشته
          </h3>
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

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <h3 className="text-xs font-semibold text-slate-800">
            رشته‌ها و سمت‌های با بیشترین کمبود در مدارس
          </h3>
          {shortage.topDisciplines.length === 0 ? (
            <p className="text-xs text-slate-400">کمبودی ثبت نشده است.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                    <th className="px-2 py-1.5 text-start font-medium">عنوان</th>
                    <th className="px-2 py-1.5 text-start font-medium">نقش</th>
                    <th className="px-2 py-1.5 text-start font-medium">ردیف</th>
                    <th className="px-2 py-1.5 text-start font-medium">کسری</th>
                    <th className="w-8 px-1 py-1.5 text-center font-medium">مخفی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shortage.topDisciplines.map((row) => (
                    <tr key={row.key}>
                      <td className="px-2 py-1.5">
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
                      <td className="whitespace-nowrap px-2 py-1.5 text-slate-500">
                        {row.sublabel}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-slate-600">
                        {numberFa.format(row.rows)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-rose-700">
                        {hoursFa(row.hours)}
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <button
                          type="button"
                          aria-label={`مخفی‌کردن ${row.label} (${row.sublabel})`}
                          title="مخفی‌کردن از تحلیل (ذخیره خودکار در مرورگر)"
                          onClick={() => onHideDiscipline(row.key)}
                          className="inline-flex rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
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
                <li
                  key={unit.orgUnitId}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/org-units/${unit.orgUnitId}`}
                        className="font-medium text-sky-800 hover:underline"
                      >
                        {unit.unitName}
                      </Link>
                      {unit.governanceType && /غیردولتی/.test(unit.governanceType) ? (
                        <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/70">
                          غیردولتی
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {[unit.educationLevel, unit.genderType]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                      {unit.studentCount !== undefined
                        ? ` · ${numberFa.format(unit.studentCount)} دانش‌آموز`
                        : ""}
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
                کمبود مراکز وابسته و اداری ({hoursFa(adminShortageHours)})
              </h4>
              <ul className="space-y-1.5 text-xs">
                {shortage.adminUnits.map((unit) => (
                  <li
                    key={unit.orgUnitId}
                    className="flex items-center justify-between gap-2"
                  >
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
    </section>
  );
}
