"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "@/components/ui/toast";
import type { DatasetKey } from "@/modules/reporting/datasets";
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
import { ReportFiltersPanel } from "./components/report-filters-panel";
import { ReportResultsTable } from "./components/report-results-table";
import {
  HAVING_OPERATOR_KEYS,
  splitInValues,
  type FilterRow,
  type ReportsWorkspaceProps,
  type SavedColumnSpec,
  type SavedHavingSpec,
  type SavedQueryExtras,
  type SavedReportSummary,
} from "./components/report-shared";
import { SaveReportDialog } from "./components/save-report-dialog";
import { SavedReportsBar } from "./components/saved-reports-bar";

export type { ReportsWorkspaceProps, SavedReportSummary };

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
        if (typeof c === "string") cols.push(c);
        else if (c && typeof c === "object" && typeof c.field === "string") {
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
      if (res.ok) toast.success("قالب گزارش حذف شد.");
      else toast.error(res.error ?? "حذف قالب ناموفق بود.");
    });
  }

  return (
    <div className="space-y-4">
      <SavedReportsBar
        savedReports={savedReports}
        onLoad={loadSavedReport}
        onDelete={handleDeleteSaved}
      />

      <ReportFiltersPanel
        datasets={datasets}
        activeDataset={activeDataset}
        selectedColumns={selectedColumns}
        filters={filters}
        sortField={sortField}
        sortDirection={sortDirection}
        showColumns={showColumns}
        canExport={canExport}
        exporting={exporting}
        isPending={isPending}
        onDatasetChange={handleDatasetChange}
        onSortFieldChange={setSortField}
        onSortDirectionChange={setSortDirection}
        onToggleShowColumns={() => setShowColumns((prev) => !prev)}
        onToggleColumn={(colKey) =>
          setSelectedColumns((prev) => {
            if (prev.includes(colKey)) {
              return prev.length > 1 ? prev.filter((item) => item !== colKey) : prev;
            }
            return [...prev, colKey];
          })
        }
        onSetAllColumns={() =>
          setSelectedColumns(activeDataset.columns.map((c) => c.key))
        }
        onResetDefaultColumns={() =>
          setSelectedColumns([...activeDataset.defaultColumns])
        }
        onAddFilter={addFilterRow}
        onUpdateFilter={(id, patch) =>
          setFilters((prev) =>
            prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
          )
        }
        onRemoveFilter={(id) =>
          setFilters((prev) => prev.filter((item) => item.id !== id))
        }
        onOpenSaveDialog={() => setSaveDialogOpen(true)}
        onExport={handleExport}
        onRun={() => executeSpec(buildSpec(1, pageSize), 1, pageSize)}
      />

      <ReportResultsTable
        result={result}
        activeDatasetKey={activeDataset.key}
        onPaginate={paginateDisplayedResult}
      />

      <SaveReportDialog
        open={saveDialogOpen}
        title={saveTitle}
        description={saveDescription}
        shared={saveShared}
        error={saveError}
        isPending={isPending}
        onOpenChange={(next) => {
          setSaveDialogOpen(next);
          if (!next) setSaveError("");
        }}
        onTitleChange={(val) => {
          setSaveTitle(val);
          if (saveError) setSaveError("");
        }}
        onDescriptionChange={setSaveDescription}
        onSharedChange={setSaveShared}
        onSubmit={handleSaveSubmit}
      />
    </div>
  );
}
