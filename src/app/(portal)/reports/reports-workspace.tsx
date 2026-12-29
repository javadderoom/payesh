"use client";

import { useState, useTransition, type FormEvent } from "react";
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
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ClientPagination } from "@/components/ui/pagination-controls";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type {
  DatasetKey,
  ReportDatasetMeta,
} from "@/modules/reporting/datasets";
import type {
  ReportAggregate,
  ReportHavingOperator,
  ReportOperator,
  ReportQuerySpec,
  ReportResult,
} from "@/modules/reporting/query-engine";
import {
  deleteSavedReportAction,
  runReportAction,
  saveReportAction,
} from "./actions";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

export interface SavedReportSummary {
  id: string;
  title: string;
  description: string | null;
  datasetKey: string;
  querySpec: Record<string, unknown>;
  isShared: boolean;
  isOwner: boolean;
}

export interface ReportsWorkspaceProps {
  datasets: ReportDatasetMeta[];
  savedReports: SavedReportSummary[];
  canExport: boolean;
}

interface FilterRow {
  id: number;
  field: string;
  operator: ReportOperator;
  value: string;
}

type SavedColumnSpec =
  | string
  | { field: string; aggregate?: ReportAggregate; alias?: string };

interface SavedHavingSpec {
  field: string;
  operator: ReportHavingOperator;
  value: unknown;
  aggregate?: ReportAggregate;
}

const HAVING_OPERATOR_KEYS: readonly string[] = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
];

interface SavedQueryExtras {
  columns: SavedColumnSpec[] | null;
  groupBy: string[];
  having: SavedHavingSpec[];
}

function splitInValues(raw: string): string[] {
  return raw
    .split(/[,،\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

const OPERATOR_ITEMS: Array<{ value: ReportOperator; label: string }> = [
  { value: "contains", label: "شامل" },
  { value: "eq", label: "برابر با" },
  { value: "neq", label: "مخالف با" },
  { value: "in", label: "در فهرست (با ویرگول جدا کنید)" },
  { value: "gt", label: "بزرگ‌تر از" },
  { value: "gte", label: "بزرگ‌تر یا مساوی" },
  { value: "lt", label: "کوچک‌تر از" },
  { value: "lte", label: "کوچک‌تر یا مساوی" },
  { value: "is_null", label: "خالی است" },
  { value: "is_not_null", label: "خالی نیست" },
];

const SORT_DIRECTION_ITEMS = [
  { value: "asc", label: "صعودی" },
  { value: "desc", label: "نزولی" },
];

function formatCellValue(value: unknown, type: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "boolean") return value ? "بله" : "خیر";
  if (type === "number" && Number.isFinite(Number(value))) {
    return numberFa.format(Number(value));
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join("، ") : "—";
  }
  return String(value);
}

/** Dynamic report builder with dataset switcher, filters, column picker, preview table, Excel export, and saved templates. */
export function ReportsWorkspace({
  datasets,
  savedReports,
  canExport,
}: ReportsWorkspaceProps) {
  const initialDataset = datasets[0];
  const [datasetKey, setDatasetKey] = useState<DatasetKey>(
    initialDataset?.key ?? "org_units"
  );
  const [selectedColumns, setSelectedColumns] = useState<string[]>(
    initialDataset ? [...initialDataset.defaultColumns] : []
  );
  const [filters, setFilters] = useState<FilterRow[]>([]);
  const [savedExtras, setSavedExtras] = useState<SavedQueryExtras | null>(null);
  const [nextFilterId, setNextFilterId] = useState(1);
  const [sortField, setSortField] = useState("");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [showColumns, setShowColumns] = useState(false);

  const [result, setResult] = useState<ReportResult | null>(null);
  const [lastExecutedSpec, setLastExecutedSpec] = useState<ReportQuerySpec | null>(null);
  const [isPending, startTransition] = useTransition();
  const [exporting, setExporting] = useState(false);

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveTitle, setSaveTitle] = useState("");
  const [saveDescription, setSaveDescription] = useState("");
  const [saveShared, setSaveShared] = useState(false);
  const [saveError, setSaveError] = useState("");

  const activeDataset =
    datasets.find((ds) => ds.key === datasetKey) ?? datasets[0];

  if (!activeDataset) {
    return (
      <p className="glass-panel rounded-2xl p-6 text-center text-sm text-slate-600">
        هیچ دیتاست گزارشی در دسترس نقش کاربری شما نیست.
      </p>
    );
  }

  function resolveSelectedColumns(): SavedColumnSpec[] {
    const base =
      selectedColumns.length > 0
        ? selectedColumns
        : [...activeDataset.defaultColumns];
    if (!savedExtras?.columns) return base;
    const selectedSet = new Set(base);
    const kept = savedExtras.columns.filter((spec) => {
      const field = typeof spec === "string" ? spec : spec.field;
      return selectedSet.has(field);
    });
    const covered = new Set(
      kept.map((spec) => (typeof spec === "string" ? spec : spec.field))
    );
    const appended = base.filter((field) => !covered.has(field));
    return [...kept, ...appended];
  }

  function buildSpec(targetPage = page, targetPageSize = pageSize) {
    const cleanFilters = filters
      .filter(
        (row) =>
          row.field &&
          (row.operator === "is_null" ||
            row.operator === "is_not_null" ||
            row.value.trim().length > 0)
      )
      .map((row) => {
        if (row.operator === "is_null" || row.operator === "is_not_null") {
          return { field: row.field, operator: row.operator };
        }
        const raw = row.value.trim();
        if (row.operator === "in") {
          return {
            field: row.field,
            operator: row.operator,
            value: splitInValues(raw),
          };
        }
        return { field: row.field, operator: row.operator, value: raw };
      });

    return {
      dataset: activeDataset.key,
      columns: resolveSelectedColumns(),
      filters: cleanFilters,
      ...(savedExtras?.groupBy.length ? { groupBy: savedExtras.groupBy } : {}),
      ...(savedExtras?.having.length ? { having: savedExtras.having } : {}),
      ...(sortField
        ? { orderBy: [{ field: sortField, direction: sortDirection }] }
        : {}),
      page: targetPage,
      pageSize: targetPageSize,
    };
  }

  function executeSpec(spec: ReportQuerySpec, targetPage: number, targetPageSize: number) {
    setPage(targetPage);
    setPageSize(targetPageSize);
    startTransition(async () => {
      const response = await runReportAction(spec);
      if (response.ok && response.result) {
        setResult(response.result);
        setLastExecutedSpec(spec);
      } else {
        toast.error(response.error ?? "اجرای گزارش ناموفق بود.");
      }
    });
  }

  function runQuery(targetPage = 1, targetPageSize = pageSize) {
    const spec = buildSpec(targetPage, targetPageSize);
    executeSpec(spec, targetPage, targetPageSize);
  }

  function paginateDisplayedResult(targetPage: number, targetPageSize: number) {
    const baseSpec = lastExecutedSpec ?? buildSpec(targetPage, targetPageSize);
    executeSpec(
      { ...baseSpec, page: targetPage, pageSize: targetPageSize },
      targetPage,
      targetPageSize
    );
  }

  function handleDatasetChange(nextKey: string) {
    const next = datasets.find((ds) => ds.key === nextKey);
    if (!next) return;
    setDatasetKey(next.key);
    setSelectedColumns([...next.defaultColumns]);
    setFilters([]);
    setSavedExtras(null);
    setSortField("");
    setSortDirection("asc");
    setPage(1);
  }

  function toggleColumn(colKey: string) {
    setSelectedColumns((prev) => {
      if (prev.includes(colKey)) {
        return prev.length > 1 ? prev.filter((item) => item !== colKey) : prev;
      }
      return [...prev, colKey];
    });
  }

  function addFilterRow() {
    const firstFilterable = activeDataset.columns.find((col) => col.filterable);
    if (!firstFilterable) return;
    setFilters((prev) => [
      ...prev,
      {
        id: nextFilterId,
        field: firstFilterable.key,
        operator: firstFilterable.type === "string" ? "contains" : "eq",
        value: "",
      },
    ]);
    setNextFilterId((prev) => prev + 1);
  }

  async function handleExport() {
    setExporting(true);
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSpec(1, 50)),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        toast.error(err.message ?? "تولید فایل اکسل ناموفق بود.");
        return;
      }
      const truncated = res.headers.get("X-Export-Truncated") === "true";
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `payesh-${activeDataset.key}.xlsx`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      if (truncated) {
        toast.warning(
          "فایل اکسل با حداکثر ۵٬۰۰۰ سطر تولید شد؛ برای دریافت همه ردیف‌ها فیلترها را محدود کنید."
        );
      } else {
        toast.success("فایل اکسل آماده و دانلود شد.");
      }
    } catch {
      toast.error("ارتباط با سرور برای خروجی اکسل برقرار نشد.");
    } finally {
      setExporting(false);
    }
  }

  function handleSaveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = saveTitle.trim();
    if (title.length < 2) {
      setSaveError("عنوان گزارش باید حداقل ۲ کاراکتر باشد.");
      return;
    }
    setSaveError("");
    const spec = buildSpec(1, pageSize);
    startTransition(async () => {
      const response = await saveReportAction({
        title,
        description: saveDescription.trim() || undefined,
        datasetKey: activeDataset.key,
        querySpec: {
          columns: spec.columns,
          filters: spec.filters,
          ...(spec.groupBy ? { groupBy: spec.groupBy } : {}),
          ...(spec.having ? { having: spec.having } : {}),
          ...(spec.orderBy ? { orderBy: spec.orderBy } : {}),
        },
        isShared: saveShared,
      });
      if (response.ok) {
        toast.success("قالب گزارش ذخیره شد.");
        setSaveTitle("");
        setSaveDescription("");
        setSaveShared(false);
        setSaveDialogOpen(false);
      } else {
        setSaveError(response.error ?? "ذخیره قالب ناموفق بود.");
      }
    });
  }

  function loadSavedReport(saved: SavedReportSummary) {
    const target = datasets.find((ds) => ds.key === saved.datasetKey);
    if (!target) return;
    setDatasetKey(target.key);
    const rawColumns = Array.isArray(saved.querySpec.columns)
      ? (saved.querySpec.columns as SavedColumnSpec[])
      : null;
    const cols: string[] = [];
    if (rawColumns) {
      for (const c of rawColumns) {
        if (typeof c === "string") {
          cols.push(c);
        } else if (c && typeof c === "object" && typeof c.field === "string") {
          cols.push(c.field);
        }
      }
    }
    const uniqueCols = Array.from(new Set(cols));
    setSelectedColumns(
      uniqueCols.length > 0 ? uniqueCols : [...target.defaultColumns]
    );

    const hasColumnObjects = Boolean(
      rawColumns?.some((c) => typeof c === "object" && c !== null)
    );
    const rawGroupBy = Array.isArray(saved.querySpec.groupBy)
      ? (saved.querySpec.groupBy as unknown[]).filter(
          (v): v is string => typeof v === "string" && v.length > 0
        )
      : [];
    const rawHaving: SavedHavingSpec[] = Array.isArray(saved.querySpec.having)
      ? (saved.querySpec.having as unknown[]).flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const entry = item as {
            field?: unknown;
            operator?: unknown;
            value?: unknown;
            aggregate?: unknown;
          };
          if (
            typeof entry.field !== "string" ||
            typeof entry.operator !== "string" ||
            !HAVING_OPERATOR_KEYS.includes(entry.operator)
          ) {
            return [];
          }
          return [
            {
              field: entry.field,
              operator: entry.operator as ReportHavingOperator,
              value: entry.value,
              ...(typeof entry.aggregate === "string"
                ? { aggregate: entry.aggregate as ReportAggregate }
                : {}),
            },
          ];
        })
      : [];
    setSavedExtras(
      hasColumnObjects || rawGroupBy.length > 0 || rawHaving.length > 0
        ? {
            columns: hasColumnObjects ? rawColumns : null,
            groupBy: rawGroupBy,
            having: rawHaving,
          }
        : null
    );

    const rawFilters = Array.isArray(saved.querySpec.filters)
      ? saved.querySpec.filters
      : [];
    let counter = nextFilterId;
    const loadedFilters: FilterRow[] = rawFilters
      .map((item) => {
        const f = item as { field?: string; operator?: ReportOperator; value?: unknown };
        if (!f.field || !f.operator) return null;
        const value = Array.isArray(f.value)
          ? f.value.map((entry) => String(entry ?? "")).join("، ")
          : f.value !== undefined && f.value !== null
            ? String(f.value)
            : "";
        return {
          id: counter++,
          field: f.field,
          operator: f.operator,
          value,
        };
      })
      .filter((row): row is FilterRow => row !== null);
    setNextFilterId(counter);
    setFilters(loadedFilters);

    const rawOrder = Array.isArray(saved.querySpec.orderBy)
      ? (saved.querySpec.orderBy[0] as { field?: string; direction?: "asc" | "desc" } | undefined)
      : undefined;
    setSortField(rawOrder?.field ?? "");
    setSortDirection(rawOrder?.direction === "desc" ? "desc" : "asc");
    setPage(1);
    toast.success(`قالب «${saved.title}» بارگذاری شد؛ برای مشاهده نتایج «اجرای گزارش» را بزنید.`);
  }

  function handleDeleteSaved(id: string) {
    startTransition(async () => {
      const res = await deleteSavedReportAction(id);
      if (res.ok) {
        toast.success("قالب گزارش حذف شد.");
      } else {
        toast.error(res.error ?? "حذف قالب ناموفق بود.");
      }
    });
  }

  const filterableColumns = activeDataset.columns.filter((col) => col.filterable);
  const sortOptions = activeDataset.columns.map((col) => ({
    value: col.key,
    label: col.label,
  }));
  if (sortField && !sortOptions.some((item) => item.value === sortField)) {
    sortOptions.push({ value: sortField, label: sortField });
  }

  return (
    <div className="space-y-4">
      {savedReports.length > 0 ? (
        <section aria-label="گزارش‌های ذخیره‌شده" className="glass-panel rounded-2xl p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Bookmark className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
            گزارش‌های ذخیره‌شده
          </p>
          <div className="flex flex-wrap gap-2">
            {savedReports.map((saved) => (
              <div
                key={saved.id}
                className="inline-flex items-center gap-1 rounded-full bg-white/70 pe-2 ps-3 py-1 text-xs ring-1 ring-slate-200/80"
              >
                <button
                  type="button"
                  onClick={() => loadSavedReport(saved)}
                  className="font-medium text-sky-800 hover:underline"
                >
                  {saved.title}
                </button>
                {saved.isOwner ? (
                  <button
                    type="button"
                    aria-label={`حذف ${saved.title}`}
                    onClick={() => handleDeleteSaved(saved.id)}
                    className="ms-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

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
                onValueChange={handleDatasetChange}
                size="md"
              />
            </div>

            <div className="w-48 space-y-1">
              <span className="text-[12px] font-medium text-slate-700">
                مرتب‌سازی بر اساس
              </span>
              <Select
                aria-label="مرتب‌سازی بر اساس"
                items={[
                  { value: "", label: "پیش‌فرض" },
                  ...sortOptions,
                ]}
                value={sortField}
                onValueChange={setSortField}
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
                    setSortDirection(next === "desc" ? "desc" : "asc")
                  }
                  size="md"
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="glass"
              size="md"
              onClick={() => setShowColumns((prev) => !prev)}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              ستون‌ها ({numberFa.format(selectedColumns.length)})
            </Button>
            <Button
              type="button"
              variant="glass"
              size="md"
              onClick={addFilterRow}
            >
              <Filter className="h-4 w-4" aria-hidden="true" />
              افزودن فیلتر
            </Button>
            <Button
              type="button"
              variant="glass"
              size="md"
              onClick={() => setSaveDialogOpen(true)}
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              ذخیره قالب
            </Button>
            {canExport ? (
              <Button
                type="button"
                variant="glass"
                size="md"
                loading={exporting}
                onClick={handleExport}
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
              onClick={() => runQuery(1, pageSize)}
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
              <p className="text-xs font-medium text-slate-700">
                انتخاب ستون‌های خروجی
              </p>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedColumns(activeDataset.columns.map((c) => c.key))
                  }
                  className="text-sky-800 hover:underline"
                >
                  همه
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedColumns([...activeDataset.defaultColumns])
                  }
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
                      onChange={() => toggleColumn(col.key)}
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
                    onValueChange={(next) =>
                      setFilters((prev) =>
                        prev.map((item) =>
                          item.id === row.id ? { ...item, field: next } : item
                        )
                      )
                    }
                    size="sm"
                  />
                </div>
                <div className="w-40">
                  <Select
                    aria-label="عملگر فیلتر"
                    items={OPERATOR_ITEMS}
                    value={row.operator}
                    onValueChange={(next) =>
                      setFilters((prev) =>
                        prev.map((item) =>
                          item.id === row.id
                            ? { ...item, operator: next as ReportOperator }
                            : item
                        )
                      )
                    }
                    size="sm"
                  />
                </div>
                {row.operator !== "is_null" && row.operator !== "is_not_null" ? (
                  <div className="min-w-[10rem] flex-1">
                    <Input
                      value={row.value}
                      onValueChange={(next) =>
                        setFilters((prev) =>
                          prev.map((item) =>
                            item.id === row.id ? { ...item, value: next } : item
                          )
                        )
                      }
                      placeholder={
                        row.operator === "in"
                          ? "مقدار۱، مقدار۲، …"
                          : "مقدار فیلتر…"
                      }
                      size="sm"
                    />
                  </div>
                ) : null}
                <button
                  type="button"
                  aria-label="حذف فیلتر"
                  onClick={() =>
                    setFilters((prev) => prev.filter((item) => item.id !== row.id))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addFilterRow}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              شرط جدید
            </button>
          </div>
        ) : null}
      </section>

      <section aria-label="نتایج گزارش" className="space-y-3">
        {!result ? (
          <p className="glass-panel rounded-2xl border-dashed p-8 text-center text-sm text-slate-500">
            مجموعه داده، ستون‌ها و فیلترها را تنظیم کنید و روی «اجرای گزارش» بزنید.
          </p>
        ) : (
          <>
            {result.dataset !== activeDataset.key ? (
              <p className="rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/80">
                نتایج نمایش‌داده‌شده مربوط به «{result.title}» است؛ برای به‌روزرسانی جدول با مجموعه داده انتخابی جدید، روی «اجرای گزارش» بزنید.
              </p>
            ) : null}
            <div className="glass-panel glass-panel-strong overflow-x-auto rounded-2xl">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200/70 text-xs text-slate-600">
                    {result.columns.map((col) => (
                      <th
                        key={col.key}
                        className="whitespace-nowrap px-3 py-2.5 font-semibold"
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/80">
                  {result.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={result.columns.length}
                        className="py-8 text-center text-xs text-slate-500"
                      >
                        هیچ ردیفی مطابق فیلترهای انتخابی پیدا نشد.
                      </td>
                    </tr>
                  ) : (
                    result.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-white/40">
                        {result.columns.map((col) => (
                          <td
                            key={col.key}
                            className="whitespace-nowrap px-3 py-2 text-xs text-slate-800"
                          >
                            {col.type === "number" ||
                            col.key.includes("code") ||
                            col.key === "phone" ||
                            col.key === "mobile" ||
                            col.key === "postal_code" ? (
                              <span dir="ltr" className="inline-block">
                                {formatCellValue(row[col.key], col.type)}
                              </span>
                            ) : (
                              formatCellValue(row[col.key], col.type)
                            )}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <ClientPagination
              page={result.page}
              totalItems={result.total}
              pageSize={result.pageSize}
              pageSizeOptions={[20, 50, 100, 200]}
              onPageChange={(nextPage) => paginateDisplayedResult(nextPage, result.pageSize)}
              onPageSizeChange={(nextSize) => paginateDisplayedResult(1, nextSize)}
            />
          </>
        )}
      </section>

      <FormDialog
        open={saveDialogOpen}
        onOpenChange={(next) => {
          setSaveDialogOpen(next);
          if (!next) setSaveError("");
        }}
        title="ذخیره قالب گزارش"
      >
        <form onSubmit={handleSaveSubmit} noValidate className="space-y-3">
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">عنوان گزارش</span>
              <Input
                value={saveTitle}
                onValueChange={(val) => {
                  setSaveTitle(val);
                  if (saveError) setSaveError("");
                }}
                placeholder="مثلاً تراز کسری مدارس ابتدایی"
                size="lg"
                aria-invalid={Boolean(saveError)}
              />
            </label>
            <FieldError message={saveError} />
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">توضیح (اختیاری)</span>
            <Input
              value={saveDescription}
              onValueChange={setSaveDescription}
              size="lg"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={saveShared}
              onChange={(event) => setSaveShared(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-700"
            />
            اشتراک‌گذاری با سایر کاربران مجاز
          </label>
          <Button type="submit" variant="filled" size="lg" loading={isPending}>
            ذخیره قالب
          </Button>
        </form>
      </FormDialog>
    </div>
  );
}
