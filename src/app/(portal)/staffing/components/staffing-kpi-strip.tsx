"use client";

import {
  AlertCircle,
  ArrowLeftRight,
  ClipboardCheck,
  Layers,
  Users,
} from "lucide-react";
import type { StaffingBalanceMode } from "@/modules/staffing/matcher";
import type { StaffingWorkbenchSummary } from "@/modules/staffing/service";
import {
  hoursFa,
  numberFa,
  type StaffingSection,
  type StaffPoolFilter,
} from "./workbench-shared";

export function StaffingKpiStrip({
  tab,
  mode,
  summary,
  onlyUnmatched,
  candPoolFilter,
  onClickSlots,
  onClickAvailable,
  onClickPool,
  onClickUnmatched,
  onClickDrafts,
}: {
  tab: StaffingSection;
  mode: StaffingBalanceMode;
  summary: StaffingWorkbenchSummary;
  onlyUnmatched: boolean;
  candPoolFilter: StaffPoolFilter;
  onClickSlots: () => void;
  onClickAvailable: () => void;
  onClickPool: () => void;
  onClickUnmatched: () => void;
  onClickDrafts: () => void;
}) {
  const displayedShortage =
    mode === "official"
      ? summary.schoolOfficialShortageHours
      : summary.schoolSimulatedShortageHours;

  return (
    <section aria-label="خلاصه جایابی" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <button
        type="button"
        onClick={onClickSlots}
        className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
          tab === "slots" && !onlyUnmatched ? "ring-2 ring-sky-500/40" : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{mode === "official" ? "کسری رسمی مدارس" : "کسری پس از پیش‌نویس"}</span>
          <Layers className="h-4 w-4 text-rose-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {hoursFa(displayedShortage)}
        </p>
        <p className="text-[11px] text-slate-500">
          {numberFa.format(summary.schoolOpenSlotCount)} ردیف باز
          {summary.schoolDraftCoveredCount > 0
            ? ` · ${numberFa.format(summary.schoolDraftCoveredCount)} تکمیل با پیش‌نویس`
            : ""}
        </p>
      </button>

      <button
        type="button"
        onClick={onClickAvailable}
        className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
          tab === "candidates" && candPoolFilter === "all"
            ? "ring-2 ring-sky-500/40"
            : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>نیروهای دارای ساعت آزاد</span>
          <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {numberFa.format(summary.availableStaffCount)} نفر
        </p>
        <p className="text-[11px] text-slate-500">
          {hoursFa(
            mode === "official"
              ? summary.availableOfficialHours
              : summary.availableSimulatedHours
          )}{" "}
          آزاد
        </p>
      </button>

      <button
        type="button"
        onClick={onClickPool}
        className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
          tab === "candidates" && candPoolFilter === "any_pool"
            ? "ring-2 ring-violet-500/40"
            : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>استخر نیرو</span>
          <ArrowLeftRight className="h-4 w-4 text-violet-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {numberFa.format(summary.poolStaffCount)} نفر
        </p>
        <p className="text-[11px] text-slate-500">
          دستی: {numberFa.format(summary.manualPoolStaffCount)} · خودکار:{" "}
          {numberFa.format(summary.autoPoolStaffCount)}
        </p>
      </button>

      <button
        type="button"
        onClick={onClickUnmatched}
        className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
          tab === "slots" && onlyUnmatched ? "ring-2 ring-amber-500/50" : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>بدون کاندیدای هم‌رشته</span>
          <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {numberFa.format(summary.unmatchedSchoolSlotCount)} ردیف
        </p>
        <p className="text-[11px] text-slate-500">نیازمند بررسی غیرمرتبط</p>
      </button>

      <button
        type="button"
        onClick={onClickDrafts}
        className={`glass-panel col-span-2 rounded-2xl p-3.5 text-start transition-all hover:shadow-md lg:col-span-1 ${
          tab === "drafts" ? "ring-2 ring-indigo-500/50" : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>پیش‌نویس‌های آماده</span>
          <ClipboardCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {numberFa.format(summary.draftCount)} ردیف
        </p>
        <p className="text-[11px] text-slate-500">
          {hoursFa(summary.draftHoursTotal)}
        </p>
      </button>
    </section>
  );
}
