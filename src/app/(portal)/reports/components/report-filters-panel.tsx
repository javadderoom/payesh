"use client";

import {
  Bookmark,
  Columns3,
  Download,
  Filter,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { Button, Input } from "glisse";
import { Select } from "@/components/ui/select";
import type { ReportDatasetMeta } from "@/modules/reporting/datasets";
import type { ReportOperator } from "@/modules/reporting/query-engine";
import {
  numberFa,
  OPERATOR_ITEMS,
  SORT_DIRECTION_ITEMS,
  type FilterRow,
} from "./report-shared";

export interface ReportFiltersPanelProps {
  datasets: ReportDatasetMeta[];
  activeDataset: ReportDatasetMeta;
  selectedColumns: string[];
  filters: FilterRow[];
  sortField: string;
  sortDirection: "asc" | "desc";
  showColumns: boolean;
  canExport: boolean;
  exporting: boolean;
  isPending: boolean;
  onDatasetChange: (key: string) => void;
  onSortFieldChange: (field: string) => void;
  onSortDirectionChange: (dir: "asc" | "desc") => void;
  onToggleShowColumns: () => void;
  onToggleColumn: (key: string) => void;
  onSetAllColumns: () => void;
  onResetDefaultColumns: () => void;
  onAddFilter: () => void;
  onUpdateFilter: (id: number, patch: Partial<FilterRow>) => void;
  onRemoveFilter: (id: number) => void;
  onOpenSaveDialog: () => void;
  onExport: () => void;
  onRun: () => void;
}

export function ReportFiltersPanel({
  datasets,
  activeDataset,
  selectedColumns,
  filters,
  sortField,
  sortDirection,
  showColumns,
  canExport,
  exporting,
  isPending,
  onDatasetChange,
  onSortFieldChange,
  onSortDirectionChange,
  onToggleShowColumns,
  onToggleColumn,
  onSetAllColumns,
  onResetDefaultColumns,
  onAddFilter,
  onUpdateFilter,
  onRemoveFilter,
  onOpenSaveDialog,
  onExport,
  onRun,
}: ReportFiltersPanelProps) {
  const filterableColumns = activeDataset.columns.filter((col) => col.filterable);
  const sortOptions = activeDataset.columns.map((col) => ({
    value: col.key,
    label: col.label,
  }));
  if (sortField && !sortOptions.some((item) => item.value === sortField)) {
    sortOptions.push({ value: sortField, label: sortField });
  }

  return (
    <section aria-label="تنظیمات گزارش" className="glass-panel space-y-4 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72 max-w-full space-y-1">
            <span className="text-[12px] font-medium text-slate-700">
              مجموعه داده
            </span>
            <Select
              aria-label="انتخاب مجموعه داده"
              items={datasets.map((ds) => ({
                value: ds.key,
                label: ds.title,
              }))}
              value={activeDataset.key}
              onValueChange={onDatasetChange}
              size="md"
            />
          </div>

          <div className="w-48 space-y-1">
            <span className="text-[12px] font-medium text-slate-700">
              مرتب‌سازی بر اساس
            </span>
            <Select
              aria-label="مرتب‌سازی بر اساس"
              items={[{ value: "", label: "پیش‌فرض" }, ...sortOptions]}
              value={sortField}
              onValueChange={onSortFieldChange}
              size="md"
            />
          </div>

          {sortField ? (
            <div className="w-28 space-y-1">
              <span className="text-[12px] font-medium text-slate-700">جهت</span>
              <Select
                aria-label="جهت مرتب‌سازی"
                items={SORT_DIRECTION_ITEMS}
                value={sortDirection}
                onValueChange={(next) =>
                  onSortDirectionChange(next === "desc" ? "desc" : "asc")
                }
                size="md"
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="glass" size="md" onClick={onToggleShowColumns}>
            <Columns3 className="h-4 w-4" aria-hidden="true" />
            ستون‌ها ({numberFa.format(selectedColumns.length)})
          </Button>
          <Button type="button" variant="glass" size="md" onClick={onAddFilter}>
            <Filter className="h-4 w-4" aria-hidden="true" />
            افزودن فیلتر
          </Button>
          <Button type="button" variant="glass" size="md" onClick={onOpenSaveDialog}>
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            ذخیره قالب
          </Button>
          {canExport ? (
            <Button
              type="button"
              variant="glass"
              size="md"
              loading={exporting}
              onClick={onExport}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              خروجی Excel
            </Button>
          ) : null}
          <Button
            type="button"
            variant="filled"
            size="md"
            loading={isPending}
            onClick={onRun}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            اجرای گزارش
          </Button>
        </div>
      </div>

      <p className="text-xs text-slate-500">{activeDataset.description}</p>

      {showColumns ? (
        <div className="space-y-2 rounded-xl border border-white/60 bg-white/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-700">انتخاب ستون‌های خروجی</p>
            <div className="flex gap-2 text-[11px]">
              <button
                type="button"
                onClick={onSetAllColumns}
                className="text-sky-800 hover:underline"
              >
                همه
              </button>
              <button
                type="button"
                onClick={onResetDefaultColumns}
                className="text-slate-600 hover:underline"
              >
                پیش‌فرض
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
            {activeDataset.columns.map((col) => {
              const checked = selectedColumns.includes(col.key);
              return (
                <label
                  key={col.key}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs ${
                    checked
                      ? "bg-sky-50 font-medium text-sky-800"
                      : "text-slate-600 hover:bg-white/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleColumn(col.key)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  <span className="truncate">{col.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}

      {filters.length > 0 ? (
        <div className="space-y-2">
          {filters.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-white/45 p-2.5"
            >
              <div className="w-48">
                <Select
                  aria-label="فیلد فیلتر"
                  items={filterableColumns.map((col) => ({
                    value: col.key,
                    label: col.label,
                  }))}
                  value={row.field}
                  onValueChange={(next) => onUpdateFilter(row.id, { field: next })}
                  size="sm"
                />
              </div>
              <div className="w-40">
                <Select
                  aria-label="عملگر فیلتر"
                  items={OPERATOR_ITEMS}
                  value={row.operator}
                  onValueChange={(next) =>
                    onUpdateFilter(row.id, { operator: next as ReportOperator })
                  }
                  size="sm"
                />
              </div>
              {row.operator !== "is_null" && row.operator !== "is_not_null" ? (
                <div className="min-w-[10rem] flex-1">
                  <Input
                    value={row.value}
                    onValueChange={(next) => onUpdateFilter(row.id, { value: next })}
                    placeholder={
                      row.operator === "in" ? "مقدار۱، مقدار۲، …" : "مقدار فیلتر…"
                    }
                    size="sm"
                  />
                </div>
              ) : null}
              <button
                type="button"
                aria-label="حذف فیلتر"
                onClick={() => onRemoveFilter(row.id)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={onAddFilter}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            شرط جدید
          </button>
        </div>
      ) : null}
    </section>
  );
}
