"use client";

import { ChevronDown, Filter, RotateCcw, Search, X } from "lucide-react";
import { Input } from "glisse";
import {
  numberFa,
  type DisciplineOption,
  type ThemeOption,
} from "./analysis-shared";

export interface AnalysisFilterBarProps {
  themeOptions: ThemeOption[];
  filteredDisciplineOptions: DisciplineOption[];
  excludedThemes: string[];
  excludedDisciplineKeys: string[];
  showGranularFilters: boolean;
  disciplineQuery: string;
  onToggleGranular: () => void;
  onDisciplineQueryChange: (q: string) => void;
  onToggleTheme: (themeKey: string) => void;
  onToggleDisciplineKey: (key: string) => void;
  onResetAll: () => void;
  onExcludeOnlyServices: () => void;
  onKeepOnlyTeaching: () => void;
}

export function AnalysisFilterBar({
  themeOptions,
  filteredDisciplineOptions,
  excludedThemes,
  excludedDisciplineKeys,
  showGranularFilters,
  disciplineQuery,
  onToggleGranular,
  onDisciplineQueryChange,
  onToggleTheme,
  onToggleDisciplineKey,
  onResetAll,
  onExcludeOnlyServices,
  onKeepOnlyTeaching,
}: AnalysisFilterBarProps) {
  if (themeOptions.length <= 1) return null;

  const excludedSet = new Set(excludedThemes);
  const excludedDiscSet = new Set(excludedDisciplineKeys);
  const hasAnyExclusion =
    excludedThemes.length > 0 || excludedDisciplineKeys.length > 0;
  const includedThemeCount = themeOptions.filter(
    (opt) => !excludedSet.has(opt.key)
  ).length;
  const hasServicesTheme = themeOptions.some((opt) => opt.key === "services");
  const hasTeachingTheme = themeOptions.some(
    (opt) => opt.key === "general_teaching" || opt.key === "vocational"
  );

  return (
    <section
      aria-label="فیلتر تجمعی موضوع شغلی"
      className="glass-panel space-y-2.5 rounded-2xl p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <Filter className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
            فیلتر تجمعی موضوع شغلی
          </span>
          <span className="text-[11px] text-slate-500">
            ({numberFa.format(includedThemeCount)} از{" "}
            {numberFa.format(themeOptions.length)} موضوع
            {excludedThemes.length > 0
              ? ` · ${numberFa.format(excludedThemes.length)} موضوع حذف‌شده`
              : ""}
            {excludedDisciplineKeys.length > 0
              ? ` · ${numberFa.format(excludedDisciplineKeys.length)} عنوان دقیق حذف‌شده`
              : ""}
            )
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={onResetAll}
            className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
              !hasAnyExclusion
                ? "bg-sky-700 text-white"
                : "bg-white/70 text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
            }`}
          >
            همه
          </button>
          {hasServicesTheme ? (
            <button
              type="button"
              onClick={onExcludeOnlyServices}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                excludedThemes.length === 1 &&
                excludedThemes[0] === "services" &&
                excludedDisciplineKeys.length === 0
                  ? "bg-sky-700 text-white"
                  : "bg-white/70 text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
              }`}
            >
              بدون خدمات
            </button>
          ) : null}
          {hasTeachingTheme ? (
            <button
              type="button"
              onClick={onKeepOnlyTeaching}
              className="rounded-lg bg-white/70 px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
            >
              فقط آموزشی
            </button>
          ) : null}
          <button
            type="button"
            aria-expanded={showGranularFilters}
            onClick={onToggleGranular}
            className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
          >
            فیلتر دقیق عنوان و سمت
            {excludedDisciplineKeys.length > 0
              ? ` (${numberFa.format(excludedDisciplineKeys.length)})`
              : ""}
            <ChevronDown
              className={`h-3 w-3 transition-transform ${showGranularFilters ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          {hasAnyExclusion ? (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-rose-700 hover:bg-rose-50"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              بازنشانی
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {themeOptions.map((opt) => {
          const isExcluded = excludedSet.has(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={!isExcluded}
              onClick={() => onToggleTheme(opt.key)}
              title={
                isExcluded
                  ? `کلیک برای افزودن دوباره «${opt.label}»`
                  : `کلیک برای حذف «${opt.label}» از جمع`
              }
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                isExcluded
                  ? "border border-dashed border-rose-300 bg-rose-50/70 text-rose-700 line-through hover:bg-rose-100/70"
                  : "bg-white/85 text-slate-800 ring-1 ring-sky-200/90 hover:bg-sky-50"
              }`}
            >
              <span>{opt.label}</span>
              {opt.shortageHours > 0 ? (
                <span
                  dir="ltr"
                  className={`inline-block text-[10px] ${
                    isExcluded ? "text-rose-500" : "text-slate-500"
                  }`}
                >
                  ({numberFa.format(opt.shortageHours)})
                </span>
              ) : null}
              {isExcluded ? (
                <X className="h-3 w-3 text-rose-500" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      {showGranularFilters ? (
        <div className="space-y-2.5 rounded-xl border border-white/70 bg-white/50 p-3">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="relative w-64 max-w-full">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                aria-label="جست‌وجوی عنوان یا سمت"
                value={disciplineQuery}
                onValueChange={onDisciplineQueryChange}
                placeholder="جست‌وجوی عنوان یا سمت…"
                size="sm"
                className="ps-8"
              />
            </div>
          </div>
          <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
            {filteredDisciplineOptions.map((opt) => {
              const isExcludedByTheme = excludedSet.has(opt.themeKey);
              const isExcluded = isExcludedByTheme || excludedDiscSet.has(opt.key);
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={!isExcluded}
                  disabled={isExcludedByTheme}
                  title={
                    isExcludedByTheme
                      ? `دسته «${opt.themeLabel}» مخفی است`
                      : undefined
                  }
                  onClick={() => onToggleDisciplineKey(opt.key)}
                  className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    isExcluded
                      ? "border border-dashed border-rose-300 bg-rose-50/80 text-rose-700 line-through disabled:cursor-not-allowed disabled:opacity-75"
                      : "bg-white text-slate-700 ring-1 ring-slate-200/90 hover:bg-sky-50"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] text-slate-400">
                    ({opt.roleLabel})
                  </span>
                  {opt.shortageHours > 0 ? (
                    <span dir="ltr" className="inline-block text-[10px] text-rose-600">
                      {numberFa.format(opt.shortageHours)}س
                    </span>
                  ) : null}
                  {isExcluded ? (
                    <X className="h-3 w-3 text-rose-500" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
