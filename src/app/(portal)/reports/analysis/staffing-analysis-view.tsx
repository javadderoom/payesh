"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ChevronDown,
  Download,
  EyeOff,
  Filter,
  Gauge,
  RotateCcw,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import type { HrIndexSummary } from "@/modules/hr-indexes/shared";
import {
  buildStaffingAnalytics,
  classifyShortageTheme,
  type AnalyticsBucket,
  type OverlapRow,
  type SurplusSlotItem,
} from "@/modules/staffing/analytics";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import { PoolBadge } from "../../staffing/match-dialog";

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

function signedNumberFa(val: number): string {
  if (val > 0) return `+${numberFa.format(val)}`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))}`;
  return "۰";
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

export interface StaffingAnalysisViewProps {
  academicYear: { id: string; code: string; title: string; isCurrent: boolean } | null;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  openSlots: readonly OpenSlotItem[];
  surplusSlots: readonly SurplusSlotItem[];
  candidates: readonly StaffCandidateItem[];
  hrIndexesSummary?: HrIndexSummary;
  canExport: boolean;
}

const ANALYSIS_FILTERS_STORAGE_KEY = "payesh:analysis-filters:v1";

/** Dedicated `/reports/analysis` page showing categorized shortages, surpluses, overlaps, and data quality alerts. */
export function StaffingAnalysisView({
  academicYear,
  years,
  openSlots,
  surplusSlots,
  candidates,
  hrIndexesSummary,
  canExport,
}: StaffingAnalysisViewProps) {
  const router = useRouter();
  const [mode, setMode] = useState<StaffingBalanceMode>("official");
  const [excludedThemes, setExcludedThemes] = useState<string[]>([]);
  const [excludedDisciplineKeys, setExcludedDisciplineKeys] = useState<string[]>([]);
  const [showGranularFilters, setShowGranularFilters] = useState(false);
  const [disciplineQuery, setDisciplineQuery] = useState("");
  const [filtersLoaded, setFiltersLoaded] = useState(false);
  const [drilldown, setDrilldown] = useState<{
    title: string;
    kind: "shortage" | "surplus";
    rows: Array<{
      key: string;
      orgUnitId: string;
      unitCode: string;
      unitName: string;
      roleLabel: string;
      disciplineName: string | null;
      requiredHours: number;
      assignedHours: number;
      diffHours: number;
    }>;
  } | null>(null);
  const yearId = academicYear?.id ?? "";

  function openOverlapDrilldown(
    overlap: OverlapRow,
    kind: "shortage" | "surplus",
    unitType: "school" | "admin_unit"
  ) {
    const unitLabel = unitType === "school" ? "مدارس" : "واحدهای اداری";
    const kindLabel = kind === "shortage" ? "کسری" : "مازاد";
    if (kind === "shortage") {
      const matched = openSlots
        .filter((s) => {
          const hrs =
            mode === "official" ? s.officialShortageHours : s.simulatedShortageHours;
          return (
            hrs > 0 &&
            s.unitType === unitType &&
            `${s.roleType}::${s.disciplineKey}` === overlap.key
          );
        })
        .map((s) => ({
          key: s.key,
          orgUnitId: s.orgUnitId,
          unitCode: s.unitCode,
          unitName: s.unitName,
          roleLabel: ROLE_TYPE_LABELS[s.roleType] ?? s.roleType,
          disciplineName: s.disciplineName,
          requiredHours: s.requiredHours,
          assignedHours:
            mode === "official"
              ? s.activeAssignedHours
              : s.activeAssignedHours + s.draftAssignedHours,
          diffHours:
            mode === "official" ? s.officialShortageHours : s.simulatedShortageHours,
        }))
        .sort((a, b) => b.diffHours - a.diffHours);
      setDrilldown({
        title: `${kindLabel} ${unitLabel} · ${overlap.label}`,
        kind,
        rows: matched,
      });
      return;
    }

    const matched = surplusSlots
      .filter((s) => {
        const hrs =
          mode === "official" ? s.officialSurplusHours : s.simulatedSurplusHours;
        return (
          hrs > 0 &&
          s.unitType === unitType &&
          `${s.roleType}::${s.disciplineKey}` === overlap.key
        );
      })
      .map((s) => ({
        key: s.key,
        orgUnitId: s.orgUnitId,
        unitCode: s.unitCode,
        unitName: s.unitName,
        roleLabel: ROLE_TYPE_LABELS[s.roleType] ?? s.roleType,
        disciplineName: s.disciplineName,
        requiredHours: s.requiredHours,
        assignedHours:
          mode === "official"
            ? s.activeAssignedHours
            : s.activeAssignedHours + s.draftAssignedHours,
        diffHours:
          mode === "official" ? s.officialSurplusHours : s.simulatedSurplusHours,
      }))
      .sort((a, b) => b.diffHours - a.diffHours);
    setDrilldown({
      title: `${kindLabel} ${unitLabel} · ${overlap.label}`,
      kind,
      rows: matched,
    });
  }

  // Restore saved default exclusions from browser storage so unused jobs stay hidden across visits.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ANALYSIS_FILTERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          excludedThemes?: unknown;
          excludedDisciplineKeys?: unknown;
        };
        if (Array.isArray(parsed.excludedThemes)) {
          setExcludedThemes(
            parsed.excludedThemes.filter((v): v is string => typeof v === "string")
          );
        }
        if (Array.isArray(parsed.excludedDisciplineKeys)) {
          setExcludedDisciplineKeys(
            parsed.excludedDisciplineKeys.filter((v): v is string => typeof v === "string")
          );
        }
      }
    } catch {
      // Ignore storage access or corrupt JSON errors.
    } finally {
      setFiltersLoaded(true);
    }
  }, []);

  // Persist every filter change automatically after initial hydration.
  useEffect(() => {
    if (!filtersLoaded) return;
    try {
      if (excludedThemes.length === 0 && excludedDisciplineKeys.length === 0) {
        window.localStorage.removeItem(ANALYSIS_FILTERS_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          ANALYSIS_FILTERS_STORAGE_KEY,
          JSON.stringify({ excludedThemes, excludedDisciplineKeys })
        );
      }
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }, [excludedThemes, excludedDisciplineKeys, filtersLoaded]);

  const themeOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; shortageHours: number; surplusHours: number }
    >();
    for (const s of openSlots) {
      const hrs = mode === "official" ? s.officialShortageHours : s.simulatedShortageHours;
      if (hrs <= 0) continue;
      const t = classifyShortageTheme(s);
      const cur = map.get(t.key) ?? {
        key: t.key,
        label: t.label,
        shortageHours: 0,
        surplusHours: 0,
      };
      cur.shortageHours += hrs;
      map.set(t.key, cur);
    }
    for (const s of surplusSlots) {
      const hrs = mode === "official" ? s.officialSurplusHours : s.simulatedSurplusHours;
      if (hrs <= 0) continue;
      const t = classifyShortageTheme(s);
      const cur = map.get(t.key) ?? {
        key: t.key,
        label: t.label,
        shortageHours: 0,
        surplusHours: 0,
      };
      cur.surplusHours += hrs;
      map.set(t.key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.shortageHours - a.shortageHours || b.surplusHours - a.surplusHours
    );
  }, [openSlots, surplusSlots, mode]);

  const disciplineOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        roleLabel: string;
        themeKey: string;
        themeLabel: string;
        shortageHours: number;
        surplusHours: number;
      }
    >();
    for (const s of openSlots) {
      const hrs = mode === "official" ? s.officialShortageHours : s.simulatedShortageHours;
      if (hrs <= 0) continue;
      const key = `${s.roleType}::${s.disciplineKey}`;
      const roleLabel = ROLE_TYPE_LABELS[s.roleType] ?? s.roleType;
      const theme = classifyShortageTheme(s);
      const cur = map.get(key) ?? {
        key,
        label: s.disciplineName ?? roleLabel,
        roleLabel,
        themeKey: theme.key,
        themeLabel: theme.label,
        shortageHours: 0,
        surplusHours: 0,
      };
      cur.shortageHours += hrs;
      map.set(key, cur);
    }
    for (const s of surplusSlots) {
      const hrs = mode === "official" ? s.officialSurplusHours : s.simulatedSurplusHours;
      if (hrs <= 0) continue;
      const key = `${s.roleType}::${s.disciplineKey}`;
      const roleLabel = ROLE_TYPE_LABELS[s.roleType] ?? s.roleType;
      const theme = classifyShortageTheme(s);
      const cur = map.get(key) ?? {
        key,
        label: s.disciplineName ?? roleLabel,
        roleLabel,
        themeKey: theme.key,
        themeLabel: theme.label,
        shortageHours: 0,
        surplusHours: 0,
      };
      cur.surplusHours += hrs;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.shortageHours - a.shortageHours || b.surplusHours - a.surplusHours
    );
  }, [openSlots, surplusSlots, mode]);

  const filteredDisciplineOptions = useMemo(() => {
    const q = normalizePersianText(disciplineQuery).toLowerCase();
    if (!q) return disciplineOptions;
    return disciplineOptions.filter((opt) =>
      normalizePersianText(`${opt.label} ${opt.roleLabel} ${opt.themeLabel}`)
        .toLowerCase()
        .includes(q)
    );
  }, [disciplineOptions, disciplineQuery]);

  const analytics = useMemo(
    () =>
      buildStaffingAnalytics({
        openSlots,
        surplusSlots,
        candidates,
        mode,
        excludedThemes,
        excludedDisciplineKeys,
      }),
    [openSlots, surplusSlots, candidates, mode, excludedThemes, excludedDisciplineKeys]
  );

  function toggleTheme(themeKey: string) {
    setExcludedThemes((prev) => {
      if (prev.includes(themeKey)) {
        return prev.filter((k) => k !== themeKey);
      }
      // Keep at least one theme included so the view never silently turns completely blank.
      const includedCount = themeOptions.filter((opt) => !prev.includes(opt.key)).length;
      if (includedCount <= 1) return prev;
      return [...prev, themeKey];
    });
  }

  function toggleDisciplineKey(key: string) {
    setExcludedDisciplineKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function resetAllFilters() {
    setExcludedThemes([]);
    setExcludedDisciplineKeys([]);
  }

  function excludeAllExcept(keepKeys: readonly string[]) {
    const keepSet = new Set(keepKeys);
    const nextExcluded = themeOptions
      .filter((opt) => !keepSet.has(opt.key))
      .map((opt) => opt.key);
    setExcludedThemes(nextExcluded);
    setExcludedDisciplineKeys([]);
  }

  const excludedSet = new Set(excludedThemes);
  const excludedDiscSet = new Set(excludedDisciplineKeys);
  const hasAnyExclusion =
    excludedThemes.length > 0 || excludedDisciplineKeys.length > 0;
  const includedThemeCount = themeOptions.filter((opt) => !excludedSet.has(opt.key)).length;
  const hasServicesTheme = themeOptions.some((opt) => opt.key === "services");
  const hasTeachingTheme = themeOptions.some(
    (opt) => opt.key === "general_teaching" || opt.key === "vocational"
  );

  function jumpToSlots(filters: Record<string, string | boolean | undefined>) {
    const params = new URLSearchParams();
    if (yearId) params.set("year", yearId);
    for (const [key, value] of Object.entries(filters)) {
      if (value === true) params.set(key, "1");
      else if (typeof value === "string" && value.length > 0) params.set(key, value);
    }
    const qs = params.toString();
    router.push(qs ? `/staffing?${qs}` : "/staffing");
  }

  function jumpToCandidates(filters: Record<string, string | boolean | undefined>) {
    const params = new URLSearchParams();
    if (yearId) params.set("year", yearId);
    for (const [key, value] of Object.entries(filters)) {
      if (value === true) params.set(key, "1");
      else if (typeof value === "string" && value.length > 0) params.set(key, value);
    }
    const qs = params.toString();
    router.push(qs ? `/staffing/candidates?${qs}` : "/staffing/candidates");
  }

  const { totals, shortage, surplus, overlaps, workforce } = analytics;
  const maxLoadPeople = Math.max(
    ...workforce.loadBuckets.map((b) => b.people),
    1
  );

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">
            تحلیل کمبود و مازاد ابلاغ‌ها
          </h1>
          <p className="text-xs text-slate-500">
            دسته‌بندی کامل کسری، مازاد، هم‌پوشانی هم‌رشته و هشدارهای کیفیت داده
            {academicYear ? ` · ${academicYear.title}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {years.length > 0 ? (
            <div className="w-56">
              <Select
                aria-label="سال تحصیلی"
                value={yearId}
                onValueChange={(nextYear) =>
                  router.push(`/reports/analysis?year=${encodeURIComponent(nextYear)}`)
                }
                items={years.map((y) => ({
                  value: y.id,
                  label: y.isCurrent ? `${y.title} (جاری)` : y.title,
                }))}
                size="md"
              />
            </div>
          ) : null}

          <div
            role="group"
            aria-label="حالت محاسبه تحلیل"
            className="inline-flex rounded-xl border border-white/70 bg-white/60 p-0.5 shadow-sm backdrop-blur"
          >
            {(
              [
                { value: "official", label: "رسمی" },
                { value: "simulated", label: "شبیه‌سازی (با پیش‌نویس)" },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={mode === item.value}
                onClick={() => setMode(item.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === item.value
                    ? "bg-sky-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {canExport ? (
            <a
              href={`/api/staffing/export?dataset=open_slots${yearId ? `&academicYearId=${encodeURIComponent(yearId)}` : ""}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              خروجی اکسل
            </a>
          ) : null}
        </div>
      </header>

      {/* Cumulative Job-Theme Filter (include/exclude any combination) */}
      {themeOptions.length > 1 ? (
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
                ({numberFa.format(includedThemeCount)} از {numberFa.format(themeOptions.length)} موضوع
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
                onClick={resetAllFilters}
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
                  onClick={() => {
                    setExcludedThemes(["services"]);
                    setExcludedDisciplineKeys([]);
                  }}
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
                  onClick={() => excludeAllExcept(["general_teaching", "vocational"])}
                  className="rounded-lg bg-white/70 px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
                >
                  فقط آموزشی
                </button>
              ) : null}
              <button
                type="button"
                aria-expanded={showGranularFilters}
                onClick={() => setShowGranularFilters((prev) => !prev)}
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
                  onClick={resetAllFilters}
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
                  onClick={() => toggleTheme(opt.key)}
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
                    onValueChange={setDisciplineQuery}
                    placeholder="جست‌وجوی عنوان یا سمت…"
                    size="sm"
                    className="ps-8"
                  />
                </div>
              </div>
              <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                {filteredDisciplineOptions.map((opt) => {
                  const isExcludedByTheme = excludedSet.has(opt.themeKey);
                  const isExcluded =
                    isExcludedByTheme || excludedDiscSet.has(opt.key);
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
                      onClick={() => toggleDisciplineKey(opt.key)}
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
      ) : null}

      {/* Executive Summary */}
      <section aria-label="خلاصه کمبود و مازاد" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>جمع کمبودها ({mode === "official" ? "رسمی" : "پس از پیش‌نویس"})</span>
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
              {signedNumberFa(totals.netHours)}
            </span>{" "}
            ساعت
          </p>
        </div>
      </section>

      {hrIndexesSummary && hrIndexesSummary.totalRows > 0 ? (
        <section
          aria-label="سقف شاخص‌های نیروی انسانی"
          className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
        >
          <div className="space-y-1">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Gauge className="h-4 w-4 text-sky-700" aria-hidden="true" />
              سقف شاخص‌های نیروی انسانی منطقه
            </h2>
            <p className="text-xs text-slate-600">
              نفری:{" "}
              <strong>
                {numberFa.format(hrIndexesSummary.person.used)} از{" "}
                {numberFa.format(hrIndexesSummary.person.allocated)} نفر
              </strong>{" "}
              (مانده: {numberFa.format(hrIndexesSummary.person.remaining)})
              {" · "}
              ساعتی:{" "}
              <strong>
                {numberFa.format(hrIndexesSummary.hour.used)} از{" "}
                {numberFa.format(hrIndexesSummary.hour.allocated)} ساعت
              </strong>{" "}
              (مانده: {numberFa.format(hrIndexesSummary.hour.remaining)})
              {" · "}
              {numberFa.format(hrIndexesSummary.totalRows)} ردیف (شامل{" "}
              {numberFa.format(hrIndexesSummary.zeroRows)} ردیف صفر)
            </p>
          </div>
          <Link
            href={
              yearId
                ? `/reports/indexes?year=${encodeURIComponent(yearId)}`
                : "/reports/indexes"
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3 text-xs font-medium text-sky-800 ring-1 ring-sky-200/80 hover:bg-sky-100"
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            مشاهده و مدیریت شاخص‌ها
          </Link>
        </section>
      ) : null}

      {/* Shortage Categorization */}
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
                  jumpToSlots({ unitType: "school", role: key });
                } else if (key === "parvareshi") {
                  jumpToSlots({ unitType: "school", role: "parvareshi_trainer" });
                } else if (key === "services") {
                  jumpToSlots({ unitType: "school", search: "خدمات" });
                } else if (key === "health") {
                  jumpToSlots({ unitType: "school", search: "بهداشت" });
                } else {
                  jumpToSlots({ unitType: "school", role: "teacher" });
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
                jumpToSlots({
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
                jumpToSlots({
                  unitType: "school",
                  gender: key === "__unknown__" ? "" : key,
                })
              }
            />
          </div>

          <div className="glass-panel space-y-2.5 rounded-2xl p-4">
            <h3 className="text-xs font-semibold text-slate-800">
              عمق کمبود
            </h3>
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
                jumpToSlots({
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
                      <tr key={row.key} className="hover:bg-white/50">
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              jumpToSlots({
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
                        <td className="whitespace-nowrap px-2 py-1.5 text-slate-500">{row.sublabel}</td>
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
                            onClick={() => toggleDisciplineKey(row.key)}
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
                      <Link
                        href={`/org-units/${unit.orgUnitId}`}
                        className="font-medium text-sky-800 hover:underline"
                      >
                        {unit.unitName}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {[unit.educationLevel, unit.genderType]
                          .filter(Boolean)
                          .join(" · ") || "—"}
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

      {/* Surplus Categorization */}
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
                  jumpToCandidates({ poolFilter: "any_pool", capacity: "all" })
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

      {/* Overlap Table */}
      <section className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Scale className="h-4 w-4 text-sky-700" aria-hidden="true" />
            هم‌پوشانی قابل جابه‌جایی (دقیقاً هم‌رشته)
          </h2>
          <span className="text-xs text-slate-500">
            جمع قابل پوشش هم‌رشته:{" "}
            <strong className="text-sky-800">
              {hoursFa(totals.totalMatchableHours)}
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
                  <tr key={row.key} className="hover:bg-white/50">
                    <td className="px-2 py-2 font-medium text-slate-900">{row.label}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-rose-700">
                      {row.schoolShortageHours > 0 ? (
                        <button
                          type="button"
                          onClick={() => openOverlapDrilldown(row, "shortage", "school")}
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
                          onClick={() => openOverlapDrilldown(row, "surplus", "school")}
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
                          onClick={() => openOverlapDrilldown(row, "surplus", "admin_unit")}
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
                          jumpToSlots({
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
      </section>

      {/* Workforce Load & Alerts */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-sky-700" aria-hidden="true" />
              توزیع بار کاری موظف پرسنل ({numberFa.format(workforce.assignedPeopleCount)} نفر)
            </h2>
            <button
              type="button"
              onClick={() =>
                jumpToCandidates({ poolFilter: "all", capacity: "available" })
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
                  jumpToCandidates({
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

      <FormDialog
        open={Boolean(drilldown)}
        onOpenChange={(next) => {
          if (!next) setDrilldown(null);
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
                  <tr key={item.key} className="hover:bg-slate-50/70">
                    <td className="px-2 py-2">
                      <Link
                        href={`/org-units/${item.orgUnitId}`}
                        className="font-medium text-sky-800 hover:underline"
                      >
                        {item.unitName}
                      </Link>
                      <span
                        dir="ltr"
                        className="ms-1.5 inline-block text-[10px] text-slate-400"
                      >
                        {item.unitCode}
                      </span>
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
    </main>
  );
}
