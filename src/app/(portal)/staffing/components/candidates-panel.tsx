"use client";

import Link from "next/link";
import { Edit3 } from "lucide-react";
import { Button, Input } from "glisse";
import { PoolBadge } from "@/components/staffing/match-badges";
import { ClientPagination } from "@/components/ui/pagination-controls";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Select } from "@/components/ui/select";
import {
  TARGET_SOURCE_LABELS,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import {
  hoursFa,
  numberFa,
  STAFF_CAPACITY_ITEMS,
  STAFF_DISC_SCOPE_ITEMS,
  STAFF_POOL_ITEMS,
  type StaffCapacityFilter,
  type StaffDisciplineFilter,
  type StaffPoolFilter,
} from "./workbench-shared";

export interface CandidatesPanelProps {
  mode: StaffingBalanceMode;
  canEdit: boolean;
  pagedCandidates: StaffCandidateItem[];
  totalItems: number;
  page: number;
  pageSize: number;
  candSearch: string;
  candGender: string;
  candDisciplineId: string;
  candDiscScope: StaffDisciplineFilter;
  candPoolFilter: StaffPoolFilter;
  candCapacity: StaffCapacityFilter;
  includeInactiveCand: boolean;
  genderItems: { value: string; label: string }[];
  disciplineItems: { value: string; label: string }[];
  onFilterChange: (patch: {
    candSearch?: string;
    candGender?: string;
    candDisciplineId?: string;
    candDiscScope?: StaffDisciplineFilter;
    candPoolFilter?: StaffPoolFilter;
    candCapacity?: StaffCapacityFilter;
    includeInactiveCand?: boolean;
  }) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEditTarget: (candidate: StaffCandidateItem) => void;
  onFindSlot: (candidate: StaffCandidateItem) => void;
}

export function CandidatesPanel({
  mode,
  canEdit,
  pagedCandidates,
  totalItems,
  page,
  pageSize,
  candSearch,
  candGender,
  candDisciplineId,
  candDiscScope,
  candPoolFilter,
  candCapacity,
  includeInactiveCand,
  genderItems,
  disciplineItems,
  onFilterChange,
  onPageChange,
  onPageSizeChange,
  onEditTarget,
  onFindSlot,
}: CandidatesPanelProps) {
  const candidateColumns: DataColumn<StaffCandidateItem>[] = [
    {
      key: "name",
      header: "نام و مشخصات",
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/personnel/${row.id}`}
              className="font-medium text-sky-800 hover:underline"
            >
              {row.fullName}
            </Link>
            <PoolBadge source={row.poolSource} />
            {!row.isActivelyWorking ? (
              <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700">
                {row.currentStatus ?? row.employmentStatus}
              </span>
            ) : null}
          </div>
          <p className="flex items-center gap-2 text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.nationalCode}
            </span>
            {row.gender ? <span>{row.gender}</span> : null}
          </p>
        </div>
      ),
    },
    {
      key: "disciplines",
      header: "رشته‌ها",
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="text-slate-800">
            {row.currentDisciplineName ?? row.primaryDisciplineName ?? "—"}
          </p>
          {row.qualifiedDisciplineNames.length > 0 ? (
            <p className="text-[11px] text-sky-700">
              صلاحیت: {row.qualifiedDisciplineNames.slice(0, 3).join("، ")}
              {row.qualifiedDisciplineNames.length > 3 ? "…" : ""}
            </p>
          ) : null}
          {row.historicalDisciplineNames.length > 0 ? (
            <p className="text-[11px] text-amber-700">
              سابقه: {row.historicalDisciplineNames.slice(0, 2).join("، ")}
              {row.historicalDisciplineNames.length > 2 ? "…" : ""}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "target",
      header: "موظفی مبنا",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-800">
            {hoursFa(row.obligatedTarget)}
          </span>
          {row.isTargetEstimated ? (
            <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/70">
              {TARGET_SOURCE_LABELS[row.targetSource]}
            </span>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              onClick={() => onEditTarget(row)}
              title="ویرایش سریع موظفی سالانه"
              className="inline-flex rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ),
    },
    {
      key: "current",
      header: "وضعیت فعلی",
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="text-slate-700">
            رسمی: {hoursFa(row.assignedActiveObligated)}
            {row.poolActiveObligated > 0 ? (
              <span className="ms-1 text-[11px] text-violet-700">
                ({numberFa.format(row.poolActiveObligated)} استخر)
              </span>
            ) : null}
          </p>
          {row.assignedDraftObligated + row.assignedDraftNonObligated > 0 ? (
            <p className="text-[11px] font-medium text-indigo-700">
              پیش‌نویس:{" "}
              {hoursFa(row.assignedDraftObligated + row.assignedDraftNonObligated)}
            </p>
          ) : null}
          {row.currentAssignments.length > 0 ? (
            <p className="max-w-60 truncate text-[11px] text-slate-500">
              {row.currentAssignments.map((a) => a.unitName).join("، ")}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "free",
      header: mode === "official" ? "آزاد رسمی" : "آزاد شبیه‌سازی",
      render: (row) => {
        const free =
          mode === "official"
            ? row.availableHoursOfficial
            : row.availableHoursSimulated;
        return free > 0 ? (
          <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
            {hoursFa(free)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">تکمیل</span>
        );
      },
    },
    {
      key: "slots",
      header: "جای خالی مرتبط",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {numberFa.format(row.matchedSlotsCount)} ردیف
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
          onClick={() => onFindSlot(row)}
        >
          یافتن مدرسه
        </Button>
      ),
    },
  ];

  return (
    <section aria-label="نیروهای آزاد و استخر" className="space-y-3">
      <div className="glass-panel space-y-2.5 rounded-2xl p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            value={candSearch}
            onValueChange={(value) => onFilterChange({ candSearch: value })}
            placeholder="جستجوی نام، کد ملی، رشته یا واحد فعلی…"
            size="md"
            clearable={false}
          />
          <Select
            aria-label="جنسیت نیرو"
            items={genderItems}
            value={candGender}
            onValueChange={(v) => onFilterChange({ candGender: v })}
            size="md"
          />
          <Select
            aria-label="منبع استخر نیرو"
            items={STAFF_POOL_ITEMS}
            value={candPoolFilter}
            onValueChange={(v) =>
              onFilterChange({ candPoolFilter: v as StaffPoolFilter })
            }
            size="md"
          />
          <Select
            aria-label="رشته تدریس نیرو"
            items={disciplineItems}
            value={candDisciplineId}
            onValueChange={(v) => onFilterChange({ candDisciplineId: v })}
            searchable
            searchPlaceholder="جستجوی رشته…"
            size="md"
          />
          <Select
            aria-label="سطح تطابق رشته نیرو"
            items={STAFF_DISC_SCOPE_ITEMS}
            value={candDiscScope}
            onValueChange={(v) =>
              onFilterChange({ candDiscScope: v as StaffDisciplineFilter })
            }
            size="md"
          />
          <Select
            aria-label="ظرفیت باقی‌مانده"
            items={STAFF_CAPACITY_ITEMS}
            value={candCapacity}
            onValueChange={(v) =>
              onFilterChange({ candCapacity: v as StaffCapacityFilter })
            }
            size="md"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              checked={includeInactiveCand}
              onChange={(e) =>
                onFilterChange({ includeInactiveCand: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-sky-700"
            />
            نمایش غیرشاغل و مرخصی
          </label>
        </div>
      </div>

      <ResponsiveDataView
        columns={candidateColumns}
        rows={pagedCandidates}
        cardListLabel="نیروهای آزاد و استخر"
        getRowKey={(row) => row.id}
        emptyState="نیرویی مطابق فیلترها پیدا نشد."
        renderCard={(row) => (
          <article className="glass-panel space-y-2 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  href={`/personnel/${row.id}`}
                  className="font-semibold text-sky-800 hover:underline"
                >
                  {row.fullName}
                </Link>
                <p className="text-[11px] text-slate-500">
                  {row.currentDisciplineName ?? row.primaryDisciplineName ?? "—"} ·{" "}
                  {row.gender ?? "نامشخص"}
                </p>
              </div>
              <PoolBadge source={row.poolSource} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-emerald-700">
                  آزاد:{" "}
                  {hoursFa(
                    mode === "official"
                      ? row.availableHoursOfficial
                      : row.availableHoursSimulated
                  )}
                </span>
                <span className="text-[11px] text-slate-500">
                  (موظفی {hoursFa(row.obligatedTarget)})
                </span>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => onEditTarget(row)}
                    title="ویرایش سریع موظفی سالانه"
                    aria-label={`ویرایش موظفی ${row.fullName}`}
                    className="inline-flex rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <Button
                type="button"
                variant="filled"
                size="sm"
                onClick={() => onFindSlot(row)}
              >
                یافتن مدرسه
              </Button>
            </div>
          </article>
        )}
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
