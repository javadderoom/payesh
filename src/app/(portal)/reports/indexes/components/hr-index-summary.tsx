"use client";

import { AlertTriangle, Clock, Gauge, Users } from "lucide-react";
import type { HrIndexSummary } from "@/modules/hr-indexes/shared";
import { formatValue, signedValue } from "./hr-index-shared";

export function HrIndexSummaryStrip({ summary }: { summary: HrIndexSummary }) {
  return (
    <section
      aria-label="خلاصه شاخص‌ها"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>شاخص‌های نفری (نفر)</span>
          <Users className="h-4 w-4 text-sky-700" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-xl font-bold text-slate-900">
          {formatValue(summary.person.allocated)} نفر
        </p>
        <p className="mt-1 text-[11px] text-slate-600">
          استفاده‌شده: {formatValue(summary.person.used)} · مانده:{" "}
          <strong className="text-sky-800">{signedValue(summary.person.remaining)}</strong>
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>شاخص‌های ساعتی (ساعت)</span>
          <Clock className="h-4 w-4 text-violet-700" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-xl font-bold text-slate-900">
          {formatValue(summary.hour.allocated)} ساعت
        </p>
        <p className="mt-1 text-[11px] text-slate-600">
          استفاده‌شده: {formatValue(summary.hour.used)} · مانده:{" "}
          <strong className="text-sky-800">{signedValue(summary.hour.remaining)}</strong>
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>پوشش ردیف‌ها</span>
          <Gauge className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-xl font-bold text-slate-900">
          {formatValue(summary.totalRows)} ردیف
        </p>
        <p className="mt-1 text-[11px] text-slate-600">
          غیرصفر: {formatValue(summary.nonZeroRows)} · صفر:{" "}
          {formatValue(summary.zeroRows)}
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>وضعیت سقف</span>
          <AlertTriangle
            className={`h-4 w-4 ${summary.exceededRows > 0 ? "text-rose-600" : "text-amber-500"}`}
            aria-hidden="true"
          />
        </div>
        <p className="mt-1.5 text-xl font-bold text-slate-900">
          {formatValue(summary.availableRows)} دارای مانده
        </p>
        <p className="mt-1 text-[11px] text-slate-600">
          تکمیل: {formatValue(summary.fullRows)} · مازاد بر شاخص:{" "}
          <strong className={summary.exceededRows > 0 ? "text-rose-700" : ""}>
            {formatValue(summary.exceededRows)}
          </strong>
        </p>
      </div>
    </section>
  );
}
