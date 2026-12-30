"use client";

import { useCallback, useMemo, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Download, Gauge, Plus, Search, Upload } from "lucide-react";
import { Button, Input } from "glisse";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import type { RoleType } from "@/core/domain-constants";
import type {
  HrIndexQuotaScope,
  HrIndexRow,
  HrIndexUnit,
} from "@/modules/hr-indexes/shared";
import {
  deleteHrIndexAction,
  importHrIndexesAction,
  saveHrIndexAction,
} from "./actions";
import {
  HrIndexDeleteDialog,
  HrIndexFormDialog,
  HrIndexImportDialog,
} from "./components/hr-index-dialogs";
import {
  formatValue,
  STATUS_FILTER_ITEMS,
  UNIT_FILTER_ITEMS,
  type HrIndexesViewProps,
} from "./components/hr-index-shared";
import { HrIndexSummaryStrip } from "./components/hr-index-summary";
import {
  buildHrIndexColumns,
  HrIndexMobileCard,
} from "./components/hr-index-table-config";

export type { HrIndexesViewProps };

/** Full CRUD, import, filter, and summary view for district HR index quotas (including zero rows). */
export function HrIndexesView({
  academicYear,
  years,
  rows,
  summary,
  positions = [],
  canEdit,
  canExport,
}: HrIndexesViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HrIndexRow | null>(null);
  const [title, setTitle] = useState("");
  const [rowNumber, setRowNumber] = useState("");
  const [districtCode, setDistrictCode] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [unit, setUnit] = useState<HrIndexUnit>("person");
  const [allocatedValue, setAllocatedValue] = useState("0");
  const [usedValue, setUsedValue] = useState("0");
  const [changeRequestValue, setChangeRequestValue] = useState("0");
  const [effectiveRatio, setEffectiveRatio] = useState("80");
  const [quotaScope, setQuotaScope] = useState<HrIndexQuotaScope>("all");
  const [linkedRoleTypes, setLinkedRoleTypes] = useState<string[]>([]);
  const [linkedPositionIds, setLinkedPositionIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [deleting, setDeleting] = useState<HrIndexRow | null>(null);

  const yearId = academicYear?.id ?? "";
  const defaultDistrictCode = rows[0]?.districtCode ?? "";
  const defaultDistrictName = rows[0]?.districtName ?? "";

  const filteredRows = useMemo(() => {
    const q = normalizePersianText(search).toLowerCase();
    return rows.filter((row) => {
      if (unitFilter !== "all" && row.unit !== unitFilter) return false;
      if (statusFilter === "nonzero" && row.status === "zero" && row.changeRequestValue === 0) {
        return false;
      }
      if (
        statusFilter !== "all" &&
        statusFilter !== "nonzero" &&
        row.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return normalizePersianText(
        `${row.title} ${row.districtName ?? ""} ${row.districtCode ?? ""} ${row.notes ?? ""}`
      )
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, unitFilter, statusFilter]);

  function openCreateDialog() {
    setEditing(null);
    setTitle("");
    setRowNumber(rows.length > 0 ? String(rows.length + 1) : "1");
    setDistrictCode(defaultDistrictCode);
    setDistrictName(defaultDistrictName);
    setUnit("person");
    setAllocatedValue("0");
    setUsedValue("0");
    setChangeRequestValue("0");
    setEffectiveRatio("80");
    setQuotaScope("all");
    setLinkedRoleTypes([]);
    setLinkedPositionIds([]);
    setNotes("");
    setFormErrors({});
    setFormOpen(true);
  }

  const openEditDialog = useCallback((row: HrIndexRow) => {
    setEditing(row);
    setTitle(row.title);
    setRowNumber(row.rowNumber !== null ? String(row.rowNumber) : "");
    setDistrictCode(row.districtCode ?? "");
    setDistrictName(row.districtName ?? "");
    setUnit(row.unit);
    setAllocatedValue(String(row.allocatedValue));
    setUsedValue(String(row.usedValue));
    setChangeRequestValue(String(row.changeRequestValue));
    setEffectiveRatio(String(row.effectiveRatio ?? 80));
    setQuotaScope(row.quotaScope ?? "all");
    setLinkedRoleTypes([...(row.linkedRoleTypes ?? [])]);
    setLinkedPositionIds([...(row.linkedPositionIds ?? [])]);
    setNotes(row.notes ?? "");
    setFormErrors({});
    setFormOpen(true);
  }, []);

  function handleSaveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errs: Record<string, string> = {};
    const cleanTitle = normalizePersianText(title);
    if (cleanTitle.length < 2) errs.title = "عنوان شاخص باید حداقل ۲ کاراکتر باشد.";
    const allocNum = Number(normalizeDigits(allocatedValue || "0").trim());
    if (!Number.isFinite(allocNum) || allocNum < 0) {
      errs.allocatedValue = "مقدار مصوب باید عددی غیرمنفی باشد.";
    }
    const usedNum = Number(normalizeDigits(usedValue || "0").trim());
    if (!Number.isFinite(usedNum) || usedNum < 0) {
      errs.usedValue = "مقدار استفاده‌شده باید عددی غیرمنفی باشد.";
    }
    const chgNum = Number(normalizeDigits(changeRequestValue || "0").trim());
    if (!Number.isFinite(chgNum) || chgNum < 0) {
      errs.changeRequestValue = "مقدار درخواست تغییر باید عددی غیرمنفی باشد.";
    }
    const ratioNum = Number(normalizeDigits(effectiveRatio || "80").trim());
    if (!Number.isFinite(ratioNum) || ratioNum < 0 || ratioNum > 100) {
      errs.effectiveRatio = "درصد مجوز مؤثر باید بین ۰ تا ۱۰۰ باشد.";
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setFormErrors({});
    startTransition(async () => {
      const res = await saveHrIndexAction({
        id: editing?.id,
        academicYearId: yearId,
        rowNumber: rowNumber.trim() || null,
        districtCode: districtCode.trim() || null,
        districtName: districtName.trim() || null,
        title: cleanTitle,
        unit,
        allocatedValue: allocNum,
        usedValue: usedNum,
        changeRequestValue: chgNum,
        effectiveRatio: ratioNum,
        quotaScope,
        linkedRoleTypes: linkedRoleTypes as RoleType[],
        linkedPositionIds,
        notes: notes.trim() || null,
      });
      if (res.ok) {
        toast.success(res.message ?? "ذخیره شد.");
        setFormOpen(false);
        router.refresh();
      } else {
        setFormErrors({ form: res.error ?? "ذخیره شاخص ناموفق بود." });
      }
    });
  }

  function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setImportError("");
    const formData = new FormData(event.currentTarget);
    formData.set("academicYearId", yearId);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setImportError("لطفاً یک فایل JSON، XLSX، XLS یا CSV انتخاب کنید.");
      return;
    }
    startTransition(async () => {
      const res = await importHrIndexesAction(formData);
      if (res.ok) {
        toast.success(res.message ?? "فایل شاخص‌ها با موفقیت وارد شد.");
        setImportOpen(false);
        router.refresh();
      } else {
        setImportError(res.error ?? "ورود فایل ناموفق بود.");
      }
    });
  }

  function handleDeleteConfirm() {
    if (!deleting) return;
    startTransition(async () => {
      const res = await deleteHrIndexAction(deleting.id);
      if (res.ok) {
        toast.success(res.message ?? "ردیف حذف شد.");
        setDeleting(null);
        router.refresh();
      } else {
        toast.error(res.error ?? "حذف ردیف ناموفق بود.");
      }
    });
  }

  const columns = useMemo(
    () =>
      buildHrIndexColumns({
        canEdit,
        onEdit: openEditDialog,
        onDelete: setDeleting,
      }),
    [canEdit, openEditDialog]
  );

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Gauge className="h-5 w-5 text-sky-700" aria-hidden="true" />
            شاخص‌های نیروی انسانی
          </h1>
          <p className="text-xs text-slate-500">
            سقف مصوب، میزان استفاده‌شده و مانده سهمیه منطقه (شامل همه ردیف‌های صفر برای تغییرات بعدی)
            {academicYear ? ` · ${academicYear.title}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {years.length > 0 ? (
            <div className="w-52">
              <Select
                aria-label="سال تحصیلی"
                value={yearId}
                onValueChange={(nextYear) =>
                  router.push(`/reports/indexes?year=${encodeURIComponent(nextYear)}`, {
                    scroll: false,
                  })
                }
                items={years.map((y) => ({
                  value: y.id,
                  label: `${y.title}${y.isCurrent ? " (جاری)" : ""}`,
                }))}
                size="sm"
              />
            </div>
          ) : null}

          <Link
            href={yearId ? `/reports/analysis?year=${encodeURIComponent(yearId)}` : "/reports/analysis"}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 hover:bg-white"
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            تحلیل کمبود و مازاد
          </Link>

          {canExport ? (
            <a
              href={`/api/hr-indexes/export${yearId ? `?academicYearId=${encodeURIComponent(yearId)}` : ""}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              خروجی Excel
            </a>
          ) : null}

          {canEdit && yearId ? (
            <>
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => {
                  setImportError("");
                  setImportOpen(true);
                }}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                ورود از فایل
              </Button>
              <Button type="button" variant="filled" size="sm" onClick={openCreateDialog}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                شاخص جدید
              </Button>
            </>
          ) : null}
        </div>
      </header>

      <HrIndexSummaryStrip summary={summary} />

      <section
        aria-label="فیلتر شاخص‌ها"
        className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl p-3"
      >
        <div className="relative min-w-[14rem] flex-1">
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            aria-label="جست‌وجوی شاخص"
            value={search}
            onValueChange={setSearch}
            placeholder="جست‌وجوی عنوان شاخص یا یادداشت…"
            size="sm"
            className="ps-8"
          />
        </div>
        <div className="w-48">
          <Select
            aria-label="فیلتر واحد سنجش"
            items={UNIT_FILTER_ITEMS}
            value={unitFilter}
            onValueChange={setUnitFilter}
            size="sm"
          />
        </div>
        <div className="w-52">
          <Select
            aria-label="فیلتر وضعیت"
            items={STATUS_FILTER_ITEMS}
            value={statusFilter}
            onValueChange={setStatusFilter}
            size="sm"
          />
        </div>
        <span className="text-xs text-slate-500">
          {formatValue(filteredRows.length)} از {formatValue(rows.length)} ردیف
        </span>
      </section>

      <section aria-label="فهرست شاخص‌های نیروی انسانی" className="min-w-0">
        <ResponsiveDataView
          columns={columns}
          rows={filteredRows}
          cardListLabel="شاخص‌های نیروی انسانی"
          getRowKey={(row) => row.id}
          emptyState="هیچ ردیف شاخصی مطابق فیلترها پیدا نشد."
          renderCard={(row) => (
            <HrIndexMobileCard
              row={row}
              canEdit={canEdit}
              onEdit={openEditDialog}
              onDelete={setDeleting}
            />
          )}
        />
      </section>

      <HrIndexFormDialog
        open={formOpen}
        editing={editing}
        isPending={isPending}
        title={title}
        rowNumber={rowNumber}
        districtCode={districtCode}
        districtName={districtName}
        unit={unit}
        allocatedValue={allocatedValue}
        usedValue={usedValue}
        changeRequestValue={changeRequestValue}
        effectiveRatio={effectiveRatio}
        quotaScope={quotaScope}
        linkedRoleTypes={linkedRoleTypes}
        linkedPositionIds={linkedPositionIds}
        positions={positions}
        notes={notes}
        formErrors={formErrors}
        onOpenChange={(next) => {
          setFormOpen(next);
          if (!next) setFormErrors({});
        }}
        onChange={(field, value) => {
          if (field === "title") {
            setTitle(value);
            if (formErrors.title) setFormErrors((p) => ({ ...p, title: "" }));
          } else if (field === "rowNumber") setRowNumber(value);
          else if (field === "districtCode") setDistrictCode(value);
          else if (field === "districtName") setDistrictName(value);
          else if (field === "unit") setUnit(value as HrIndexUnit);
          else if (field === "allocatedValue") {
            setAllocatedValue(value);
            if (formErrors.allocatedValue) {
              setFormErrors((p) => ({ ...p, allocatedValue: "" }));
            }
          } else if (field === "usedValue") {
            setUsedValue(value);
            if (formErrors.usedValue) {
              setFormErrors((p) => ({ ...p, usedValue: "" }));
            }
          } else if (field === "changeRequestValue") {
            setChangeRequestValue(value);
            if (formErrors.changeRequestValue) {
              setFormErrors((p) => ({ ...p, changeRequestValue: "" }));
            }
          } else if (field === "effectiveRatio") {
            setEffectiveRatio(value);
            if (formErrors.effectiveRatio) {
              setFormErrors((p) => ({ ...p, effectiveRatio: "" }));
            }
          } else if (field === "quotaScope") {
            setQuotaScope(value as HrIndexQuotaScope);
          } else if (field === "notes") setNotes(value);
        }}
        onToggleRole={(role) =>
          setLinkedRoleTypes((prev) =>
            prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
          )
        }
        onTogglePosition={(id) =>
          setLinkedPositionIds((prev) =>
            prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
          )
        }
        onSubmit={handleSaveSubmit}
      />

      <HrIndexImportDialog
        open={importOpen}
        importError={importError}
        isPending={isPending}
        onOpenChange={(next) => {
          setImportOpen(next);
          if (!next) setImportError("");
        }}
        onSubmit={handleImportSubmit}
      />

      <HrIndexDeleteDialog
        target={deleting}
        isPending={isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDeleteConfirm}
      />
    </main>
  );
}
