"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Download,
  Gauge,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { normalizePersianText } from "@/core/normalization";
import type { HrIndexRow, HrIndexSummary } from "@/modules/hr-indexes/shared";
import {
  buildStaffingAnalytics,
  classifyShortageTheme,
  formatSlotPositionLabel,
  type OverlapRow,
  type SurplusSlotItem,
} from "@/modules/staffing/analytics";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  StaffingBalanceMode,
  TeachingTrack,
} from "@/modules/staffing/matcher";
import { slotCategoryKey } from "@/modules/staffing/service-types";
import { AnalysisFilterBar } from "./components/analysis-filter-bar";
import {
  ANALYSIS_FILTERS_STORAGE_KEY,
  hoursFa,
  LEGACY_ANALYSIS_FILTERS_STORAGE_KEY,
  LOW_NOISE_EXCLUDED_THEMES,
  LOW_NOISE_STATE,
  numberFa,
  RAW_NOISE_STATE,
  signedNumberFa,
  type DisciplineOption,
  type DrilldownState,
  type NoiseFilterState,
  type ThemeOption,
} from "./components/analysis-shared";
import {
  OverlapDrilldownDialog,
  OverlapTable,
} from "./components/overlap-and-drilldown";
import { ShortageAnalysisSection } from "./components/shortage-analysis-section";
import { SurplusAnalysisSection } from "./components/surplus-analysis-section";
import { WorkforceAlertsSection } from "./components/workforce-alerts-section";

export interface StaffingAnalysisViewProps {
  academicYear: { id: string; code: string; title: string; isCurrent: boolean } | null;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  openSlots: readonly OpenSlotItem[];
  surplusSlots: readonly SurplusSlotItem[];
  candidates: readonly StaffCandidateItem[];
  hrIndexesSummary?: HrIndexSummary;
  hrIndexRows?: readonly HrIndexRow[];
  canExport: boolean;
}

/** Dedicated `/reports/analysis` page showing categorized shortages, surpluses, overlaps, and data quality alerts. */
export function StaffingAnalysisView({
  academicYear,
  years,
  openSlots,
  surplusSlots,
  candidates,
  hrIndexesSummary,
  hrIndexRows = [],
  canExport,
}: StaffingAnalysisViewProps) {
  const router = useRouter();
  const [mode, setMode] = useState<StaffingBalanceMode>("official");
  const [excludedThemes, setExcludedThemes] = useState<string[]>([
    ...LOW_NOISE_EXCLUDED_THEMES,
  ]);
  const [excludedDisciplineKeys, setExcludedDisciplineKeys] = useState<string[]>([]);
  const [noiseFilters, setNoiseFilters] = useState<NoiseFilterState>(LOW_NOISE_STATE);
  const [showGranularFilters, setShowGranularFilters] = useState(false);
  const [disciplineQuery, setDisciplineQuery] = useState("");
  const [filtersLoaded, setFiltersLoaded] = useState(false);
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);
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
            slotCategoryKey(s) === overlap.key
          );
        })
        .map((s) => ({
          key: s.key,
          orgUnitId: s.orgUnitId,
          unitCode: s.unitCode,
          unitName: s.unitName,
          governanceType: s.governanceType,
          studentCount: s.studentCount,
          roleLabel: formatSlotPositionLabel(s),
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
          slotCategoryKey(s) === overlap.key
        );
      })
      .map((s) => ({
        key: s.key,
        orgUnitId: s.orgUnitId,
        unitCode: s.unitCode,
        unitName: s.unitName,
        governanceType: s.governanceType,
        studentCount: s.studentCount,
        roleLabel: formatSlotPositionLabel(s),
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

  useEffect(() => {
    try {
      const rawV2 = window.localStorage.getItem(ANALYSIS_FILTERS_STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as {
          excludedThemes?: unknown;
          excludedDisciplineKeys?: unknown;
          noiseFilters?: Partial<NoiseFilterState>;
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
        if (parsed.noiseFilters && typeof parsed.noiseFilters === "object") {
          setNoiseFilters({
            excludeNonPublic: Boolean(parsed.noiseFilters.excludeNonPublic),
            excludeZeroStudentUnits: Boolean(
              parsed.noiseFilters.excludeZeroStudentUnits
            ),
            minStudents:
              typeof parsed.noiseFilters.minStudents === "number"
                ? Math.max(0, parsed.noiseFilters.minStudents)
                : 0,
            excludeZeroQuotaRoles: Boolean(parsed.noiseFilters.excludeZeroQuotaRoles),
            effectiveRatioOverride:
              typeof parsed.noiseFilters.effectiveRatioOverride === "number"
                ? Math.min(100, Math.max(0, parsed.noiseFilters.effectiveRatioOverride))
                : null,
            reconcileSameGroup: Boolean(parsed.noiseFilters.reconcileSameGroup),
          });
        }
      } else {
        const rawV1 = window.localStorage.getItem(LEGACY_ANALYSIS_FILTERS_STORAGE_KEY);
        if (rawV1) {
          const parsed = JSON.parse(rawV1) as {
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
          setNoiseFilters(RAW_NOISE_STATE);
        }
      }
    } catch {
      // Ignore storage access or corrupt JSON errors.
    } finally {
      setFiltersLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!filtersLoaded) return;
    try {
      window.localStorage.setItem(
        ANALYSIS_FILTERS_STORAGE_KEY,
        JSON.stringify({
          excludedThemes,
          excludedDisciplineKeys,
          noiseFilters,
        })
      );
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }, [excludedThemes, excludedDisciplineKeys, noiseFilters, filtersLoaded]);

  const themeOptions = useMemo<ThemeOption[]>(() => {
    const map = new Map<string, ThemeOption>();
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

  const disciplineOptions = useMemo<DisciplineOption[]>(() => {
    const map = new Map<string, DisciplineOption>();
    const titleSets = new Map<string, Set<string>>();
    const ingest = (
      s: {
        roleType: OpenSlotItem["roleType"];
        teachingTrack?: TeachingTrack;
        positionTitles?: string[];
        disciplineKey: string;
        disciplineName: string | null;
      },
      hrs: number,
      field: "shortageHours" | "surplusHours"
    ) => {
      if (hrs <= 0) return;
      const key = slotCategoryKey(s);
      let tSet = titleSets.get(key);
      if (!tSet) {
        tSet = new Set();
        titleSets.set(key, tSet);
      }
      for (const t of s.positionTitles ?? []) {
        if (t) tSet.add(t);
      }
      const roleLabel = formatSlotPositionLabel({
        roleType: s.roleType,
        positionTitles: Array.from(tSet),
      });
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
      cur.roleLabel = roleLabel;
      cur[field] += hrs;
      map.set(key, cur);
    };
    for (const s of openSlots) {
      ingest(
        s,
        mode === "official" ? s.officialShortageHours : s.simulatedShortageHours,
        "shortageHours"
      );
    }
    for (const s of surplusSlots) {
      ingest(
        s,
        mode === "official" ? s.officialSurplusHours : s.simulatedSurplusHours,
        "surplusHours"
      );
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
        noiseOptions: {
          ...noiseFilters,
          hrIndexRows,
        },
      }),
    [
      openSlots,
      surplusSlots,
      candidates,
      mode,
      excludedThemes,
      excludedDisciplineKeys,
      noiseFilters,
      hrIndexRows,
    ]
  );

  function toggleTheme(themeKey: string) {
    setExcludedThemes((prev) => {
      if (prev.includes(themeKey)) return prev.filter((k) => k !== themeKey);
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

  const {
    hiddenSummary,
    quotaPressureRows,
    totals,
    shortage,
    surplus,
    overlaps,
    workforce,
  } = analytics;
  const exhaustedQuotaCount = quotaPressureRows.filter(
    (r) =>
      r.allocatedValue > 0 &&
      r.quotaScope !== "non_obligated" &&
      r.effectiveRemaining <= 0
  ).length;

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
                  router.push(`/reports/analysis?year=${encodeURIComponent(nextYear)}`, {
                    scroll: false,
                  })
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

      <AnalysisFilterBar
        themeOptions={themeOptions}
        filteredDisciplineOptions={filteredDisciplineOptions}
        excludedThemes={excludedThemes}
        excludedDisciplineKeys={excludedDisciplineKeys}
        noiseFilters={noiseFilters}
        exhaustedQuotaCount={exhaustedQuotaCount}
        hiddenSummary={hiddenSummary}
        showGranularFilters={showGranularFilters}
        disciplineQuery={disciplineQuery}
        onToggleGranular={() => setShowGranularFilters((prev) => !prev)}
        onDisciplineQueryChange={setDisciplineQuery}
        onToggleTheme={toggleTheme}
        onToggleDisciplineKey={toggleDisciplineKey}
        onUpdateNoise={(patch) =>
          setNoiseFilters((prev) => ({ ...prev, ...patch }))
        }
        onApplyLowNoise={() => {
          setExcludedThemes([...LOW_NOISE_EXCLUDED_THEMES]);
          setExcludedDisciplineKeys([]);
          setNoiseFilters(LOW_NOISE_STATE);
        }}
        onResetAll={() => {
          setExcludedThemes([]);
          setExcludedDisciplineKeys([]);
          setNoiseFilters(RAW_NOISE_STATE);
        }}
        onExcludeOnlyServices={() => {
          setExcludedThemes(["services"]);
          setExcludedDisciplineKeys([]);
          setNoiseFilters(RAW_NOISE_STATE);
        }}
        onKeepOnlyTeaching={() => {
          const keepSet = new Set(["general_teaching", "vocational"]);
          setExcludedThemes(
            themeOptions.filter((opt) => !keepSet.has(opt.key)).map((opt) => opt.key)
          );
          setExcludedDisciplineKeys([]);
          setNoiseFilters({
            ...RAW_NOISE_STATE,
            excludeNonPublic: true,
            reconcileSameGroup: true,
          });
        }}
      />

      <section aria-label="خلاصه کمبود و مازاد" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {noiseFilters.excludeZeroQuotaRoles
                ? "کسری قابل ابلاغ (در سقف شاخص)"
                : `جمع کمبودها (${mode === "official" ? "رسمی" : "پس از پیش‌نویس"})`}
            </span>
            <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-rose-700">
            {hoursFa(totals.totalShortageHours)}
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            مدارس: {hoursFa(totals.schoolShortageHours)} ({numberFa.format(totals.schoolShortageRows)} ردیف)
            {" · "}
            اداری: {hoursFa(totals.adminShortageHours)} ({numberFa.format(totals.adminShortageRows)} ردیف)
            {hiddenSummary.quotaBlockedShortageHours > 0 ? (
              <span className="mt-0.5 block font-medium text-amber-800">
                نیاز اسمی مسدودشده توسط شاخص:{" "}
                {hoursFa(hiddenSummary.quotaBlockedShortageHours)} (
                {numberFa.format(hiddenSummary.quotaBlockedShortageRows)} ردیف)
              </span>
            ) : null}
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

      {quotaPressureRows.length > 0 ? (
        <section
          aria-label="وضعیت سقف شاخص‌های متصل"
          className="glass-panel space-y-2.5 rounded-2xl p-4"
        >
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Gauge className="h-4 w-4 text-indigo-700" aria-hidden="true" />
            وضعیت سقف شاخص‌های متصل (مازاد بر مجوز مؤثر)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 text-[11px] text-slate-500">
                  <th className="px-2 py-1.5 text-start font-medium">شاخص</th>
                  <th className="whitespace-nowrap px-2 py-1.5 text-start font-medium">مصوب (۱۰۰٪)</th>
                  <th className="whitespace-nowrap px-2 py-1.5 text-start font-medium">مجوز مؤثر</th>
                  <th className="whitespace-nowrap px-2 py-1.5 text-start font-medium">استفاده‌شده</th>
                  <th className="whitespace-nowrap px-2 py-1.5 text-start font-medium">مانده مجوز</th>
                  <th className="whitespace-nowrap px-2 py-1.5 text-start font-medium">نیاز مسدودشده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotaPressureRows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-2 py-1.5 font-medium text-slate-800">{row.title}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-slate-600">
                      <span dir="ltr" className="inline-block">
                        {numberFa.format(row.allocatedValue)}
                      </span>{" "}
                      {row.unit === "person" ? "نفر" : "ساعت"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-sky-800">
                      <span dir="ltr" className="inline-block font-semibold">
                        {numberFa.format(row.effectiveAllocated)}
                      </span>{" "}
                      <span className="text-[10px] text-slate-400">
                        ({numberFa.format(row.effectiveRatio)}٪)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-slate-700">
                      <span dir="ltr" className="inline-block">
                        {numberFa.format(row.usedValue)}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-2 py-1.5 font-semibold ${
                        row.effectiveRemaining < 0
                          ? "text-rose-700"
                          : row.effectiveRemaining > 0
                            ? "text-emerald-700"
                            : "text-slate-500"
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {signedNumberFa(row.effectiveRemaining)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-amber-800">
                      {row.blockedShortageHours > 0
                        ? `${hoursFa(row.blockedShortageHours)} (${numberFa.format(row.blockedShortageRows)} ردیف)`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <ShortageAnalysisSection
        shortage={shortage}
        adminShortageHours={totals.adminShortageHours}
        quotaPressureRows={quotaPressureRows}
        onJumpToSlots={jumpToSlots}
        onHideDiscipline={toggleDisciplineKey}
      />

      <SurplusAnalysisSection
        surplus={surplus}
        schoolSurplusHours={totals.schoolSurplusHours}
        onJumpToCandidates={jumpToCandidates}
      />

      <OverlapTable
        overlaps={overlaps}
        totalMatchableHours={totals.totalMatchableHours}
        onOpenDrilldown={openOverlapDrilldown}
        onJumpToSlots={jumpToSlots}
      />

      <WorkforceAlertsSection
        workforce={workforce}
        totals={totals}
        onJumpToCandidates={jumpToCandidates}
      />

      <OverlapDrilldownDialog
        drilldown={drilldown}
        onClose={() => setDrilldown(null)}
      />
    </main>
  );
}
