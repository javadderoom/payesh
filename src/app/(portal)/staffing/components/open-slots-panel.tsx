"use client";

import Link from "next/link";
import { Button, Input } from "glisse";
import { PoolBadge } from "@/components/staffing/match-badges";
import { ClientPagination } from "@/components/ui/pagination-controls";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Select } from "@/components/ui/select";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import type { HrIndexRow } from "@/modules/hr-indexes/shared";
import { formatSlotPositionLabel } from "@/modules/staffing/analytics";
import { matchSlotToHrIndex } from "@/modules/staffing/hr-index-mapping";
import type {
  OpenSlotItem,
  StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import {
  COVERAGE_ITEMS,
  hoursFa,
  numberFa,
  SLOT_POOL_ITEMS,
  UNIT_TYPE_FILTER_ITEMS,
  type CoverageFilter,
  type SlotPoolFilter,
} from "./workbench-shared";

export interface OpenSlotsPanelProps {
  mode: StaffingBalanceMode;
  pagedSlots: OpenSlotItem[];
  totalItems: number;
  page: number;
  pageSize: number;
  slotSearch: string;
  slotUnitType: "school" | "all" | "admin_unit";
  slotEducationLevel: string;
  slotGender: string;
  slotRole: string;
  slotDisciplineId: string;
  slotPoolFilter: SlotPoolFilter;
  slotCoverage: CoverageFilter;
  hideServices: boolean;
  onlyUnmatched: boolean;
  educationItems: { value: string; label: string }[];
  genderItems: { value: string; label: string }[];
  roleItems: { value: string; label: string }[];
  disciplineItems: { value: string; label: string }[];
  hrIndexRows?: readonly HrIndexRow[];
  onFilterChange: (patch: {
    slotSearch?: string;
    slotUnitType?: "school" | "all" | "admin_unit";
    slotEducationLevel?: string;
    slotGender?: string;
    slotRole?: string;
    slotDisciplineId?: string;
    slotPoolFilter?: SlotPoolFilter;
    slotCoverage?: CoverageFilter;
    hideServices?: boolean;
    onlyUnmatched?: boolean;
  }) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onFindStaff: (slot: OpenSlotItem) => void;
}

export function OpenSlotsPanel({
  mode,
  pagedSlots,
  totalItems,
  page,
  pageSize,
  slotSearch,
  slotUnitType,
  slotEducationLevel,
  slotGender,
  slotRole,
  slotDisciplineId,
  slotPoolFilter,
  slotCoverage,
  hideServices,
  onlyUnmatched,
  educationItems,
  genderItems,
  roleItems,
  disciplineItems,
  hrIndexRows = [],
  onFilterChange,
  onPageChange,
  onPageSizeChange,
  onFindStaff,
}: OpenSlotsPanelProps) {
  const slotColumns: DataColumn<OpenSlotItem>[] = [
    {
      key: "unit",
      header: "واحد سازمانی",
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/org-units/${row.orgUnitId}`}
              className="font-medium text-sky-800 hover:underline"
            >
              {row.unitName}
            </Link>
            <PoolBadge source={row.poolSource} />
          </div>
          <p className="flex items-center gap-2 text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.unitCode}
            </span>
            {row.educationLevel ? <span>{row.educationLevel}</span> : null}
            {row.genderType ? <span>{row.genderType}</span> : null}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "نقش / رشته",
      render: (row) => {
        const quota = matchSlotToHrIndex(row, hrIndexRows);
        return (
          <div className="space-y-0.5">
            <p className="text-slate-800">
              {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {row.disciplineName ? (
                <p className="text-[11px] text-slate-500">
                  {formatSlotPositionLabel(row)}
                </p>
              ) : null}
              {quota?.isExhausted ? (
                <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                  {quota.effectiveRemaining < 0
                    ? `مازاد بر شاخص ${numberFa.format(quota.ratio)}٪`
                    : `شاخص ${numberFa.format(quota.ratio)}٪ تکمیل`}
                </span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      key: "required",
      header: "نیاز",
      render: (row) => (
        <span className="whitespace-nowrap">{hoursFa(row.requiredHours)}</span>
      ),
    },
    {
      key: "assigned",
      header: "ابلاغی",
      render: (row) => (
        <div className="space-y-0.5 whitespace-nowrap">
          <p className="text-slate-800">{hoursFa(row.activeAssignedHours)}</p>
          {row.draftAssignedHours > 0 ? (
            <p className="text-[11px] font-medium text-indigo-700">
              + {numberFa.format(row.draftAssignedHours)} پیش‌نویس
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "shortage",
      header: mode === "official" ? "کسری رسمی" : "کسری شبیه‌سازی",
      render: (row) => {
        const val =
          mode === "official"
            ? row.officialShortageHours
            : row.simulatedShortageHours;
        return val > 0 ? (
          <span className="inline-flex whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/70">
            {hoursFa(val)}
          </span>
        ) : (
          <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/70">
            تکمیل با پیش‌نویس
          </span>
        );
      },
    },
    {
      key: "matches",
      header: "کاندیدای مرتبط",
      render: (row) =>
        row.matchedCandidatesCount > 0 ? (
          <span className="whitespace-nowrap text-xs font-medium text-slate-700">
            {numberFa.format(row.matchedCandidatesCount)} نفر
            {row.directOrQualifiedCount > 0 ? (
              <span className="ms-1 text-[11px] text-emerald-700">
                ({numberFa.format(row.directOrQualifiedCount)} اصلی/صلاحیت)
              </span>
            ) : null}
          </span>
        ) : (
          <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/70">
            بدون هم‌رشته
          </span>
        ),
    },
    {
      key: "actions",
      header: "اقدام",
      render: (row) => (
        <Button
          type="button"
          variant="filled"
          size="sm"
          className="whitespace-nowrap"
          onClick={() => onFindStaff(row)}
        >
          یافتن نیرو
        </Button>
      ),
    },
  ];

  return (
    <section aria-label="جای‌های خالی مدارس" className="space-y-3">
      <div className="glass-panel space-y-2.5 rounded-2xl p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            value={slotSearch}
            onValueChange={(value) => onFilterChange({ slotSearch: value })}
            placeholder="جستجوی مدرسه، کد یا رشته…"
            size="md"
            clearable={false}
          />
          <Select
            aria-label="نوع واحد"
            items={UNIT_TYPE_FILTER_ITEMS}
            value={slotUnitType}
            onValueChange={(v) =>
              onFilterChange({ slotUnitType: v as typeof slotUnitType })
            }
            size="md"
          />
          <Select
            aria-label="دوره تحصیلی"
            items={educationItems}
            value={slotEducationLevel}
            onValueChange={(v) => onFilterChange({ slotEducationLevel: v })}
            size="md"
          />
          <Select
            aria-label="جنسیت واحد"
            items={genderItems}
            value={slotGender}
            onValueChange={(v) => onFilterChange({ slotGender: v })}
            size="md"
          />
          <Select
            aria-label="نقش"
            items={roleItems}
            value={slotRole}
            onValueChange={(v) => onFilterChange({ slotRole: v })}
            searchable
            searchPlaceholder="جستجوی نقش…"
            size="md"
          />
          <Select
            aria-label="رشته تدریس"
            items={disciplineItems}
            value={slotDisciplineId}
            onValueChange={(v) => onFilterChange({ slotDisciplineId: v })}
            searchable
            searchPlaceholder="جستجوی رشته…"
            size="md"
          />
          <Select
            aria-label="وضعیت استخر واحد"
            items={SLOT_POOL_ITEMS}
            value={slotPoolFilter}
            onValueChange={(v) =>
              onFilterChange({ slotPoolFilter: v as SlotPoolFilter })
            }
            size="md"
          />
          <Select
            aria-label="وضعیت پوشش"
            items={COVERAGE_ITEMS}
            value={slotCoverage}
            onValueChange={(v) =>
              onFilterChange({ slotCoverage: v as CoverageFilter })
            }
            size="md"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              checked={hideServices}
              onChange={(e) => onFilterChange({ hideServices: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-sky-700"
            />
            پنهان‌کردن خدمات
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              checked={onlyUnmatched}
              onChange={(e) => onFilterChange({ onlyUnmatched: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            فقط بدون کاندیدای هم‌رشته
          </label>
        </div>
      </div>

      <ResponsiveDataView
        columns={slotColumns}
        rows={pagedSlots}
        cardListLabel="جای‌های خالی"
        getRowKey={(row) => row.key}
        emptyState="جای خالی مطابق فیلترها پیدا نشد."
        renderCard={(row) => {
          const quota = matchSlotToHrIndex(row, hrIndexRows);
          return (
          <article className="glass-panel space-y-2 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  href={`/org-units/${row.orgUnitId}`}
                  className="font-semibold text-sky-800 hover:underline"
                >
                  {row.unitName}
                </Link>
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span dir="ltr" className="inline-block">
                    {row.unitCode}
                  </span>
                  {row.educationLevel ? <span>· {row.educationLevel}</span> : null}
                  <span>· {row.genderType ?? "نامشخص"}</span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[11px] text-slate-600">
                    {row.disciplineName ?? formatSlotPositionLabel(row)}
                    {row.disciplineName && row.positionTitles?.length
                      ? ` · ${formatSlotPositionLabel(row)}`
                      : ""}
                  </p>
                  {quota?.isExhausted ? (
                    <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                      {quota.effectiveRemaining < 0
                        ? `مازاد بر شاخص ${numberFa.format(quota.ratio)}٪`
                        : `شاخص ${numberFa.format(quota.ratio)}٪ تکمیل`}
                    </span>
                  ) : null}
                </div>
              </div>
              <PoolBadge source={row.poolSource} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-rose-700">
                  کسری:{" "}
                  {hoursFa(
                    mode === "official"
                      ? row.officialShortageHours
                      : row.simulatedShortageHours
                  )}
                </span>
                <span className="text-[11px] text-slate-500">
                  {row.matchedCandidatesCount > 0
                    ? `(${numberFa.format(row.matchedCandidatesCount)} کاندیدا)`
                    : "(بدون هم‌رشته)"}
                </span>
              </div>
              <Button
                type="button"
                variant="filled"
                size="sm"
                onClick={() => onFindStaff(row)}
              >
                یافتن نیرو
              </Button>
            </div>
          </article>
          );
        }}
      />

      <ClientPagination
        page={page}
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
