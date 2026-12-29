"use client";

import { AlertTriangle, BarChart3, Building2, Users } from "lucide-react";
import type { StaffingAnalytics } from "@/modules/staffing/analytics";
import { hoursFa, numberFa } from "./analysis-shared";

export function WorkforceAlertsSection({
  workforce,
  totals,
  onJumpToCandidates,
}: {
  workforce: StaffingAnalytics["workforce"];
  totals: StaffingAnalytics["totals"];
  onJumpToCandidates: (filters: Record<string, string | boolean | undefined>) => void;
}) {
  const maxLoadPeople = Math.max(
    ...workforce.loadBuckets.map((b) => b.people),
    1
  );

  return (
    <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-sky-700" aria-hidden="true" />
            توزیع بار کاری موظف پرسنل (
            {numberFa.format(workforce.assignedPeopleCount)} نفر)
          </h2>
          <button
            type="button"
            onClick={() =>
              onJumpToCandidates({ poolFilter: "all", capacity: "available" })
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
              <li
                key={flag.key}
                className="flex items-center justify-between gap-2 py-2"
              >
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
    </section>
  );
}
