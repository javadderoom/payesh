"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Download,
  Gauge,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  HR_INDEX_STATUS_LABELS,
  HR_INDEX_UNIT_LABELS,
  type HrIndexRow,
  type HrIndexStatus,
  type HrIndexSummary,
  type HrIndexUnit,
} from "@/modules/hr-indexes/shared";
import {
  deleteHrIndexAction,
  importHrIndexesAction,
  saveHrIndexAction,
} from "./actions";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

function formatValue(val: number): string {
  return numberFa.format(val);
}

function signedValue(val: number): string {
  if (val > 0) return `+${numberFa.format(val)}`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))}`;
  return "۰";
}

function StatusBadge({ status }: { status: HrIndexStatus }) {
  const styles: Record<HrIndexStatus, string> = {
    available: "bg-sky-50 text-sky-800 ring-sky-200/80",
    full: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    exceeded: "bg-rose-50 text-rose-700 ring-rose-200/80",
    zero: "bg-slate-100 text-slate-500 ring-slate-200/80",
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${styles[status]}`}
    >
      {HR_INDEX_STATUS_LABELS[status]}
    </span>
  );
}

const UNIT_FILTER_ITEMS = [
  { value: "all", label: "همه واحدها (نفر و ساعت)" },
  { value: "person", label: "فقط نفری (نفر)" },
  { value: "hour", label: "فقط ساعتی (ساعت)" },
];

const STATUS_FILTER_ITEMS = [
  { value: "all", label: "همه ردیف‌ها (شامل صفر)" },
  { value: "nonzero", label: "فقط غیرصفر" },
  { value: "available", label: "دارای مانده" },
  { value: "full", label: "تکمیل" },
  { value: "exceeded", label: "مازاد بر شاخص" },
  { value: "zero", label: "فقط صفر" },
];

const UNIT_SELECT_ITEMS = [
  { value: "person", label: "نفر" },
  { value: "hour", label: "ساعت" },
];

export interface HrIndexesViewProps {
  academicYear: { id: string; code: string; title: string } | null;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  rows: readonly HrIndexRow[];
  summary: HrIndexSummary;
  canEdit: boolean;
  canExport: boolean;
}

/** Full CRUD, import, filter, and summary view for district HR index quotas (including zero rows). */
export function HrIndexesView({
  academicYear,
  years,
  rows,
  summary,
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
    setNotes("");
    setFormErrors({});
    setFormOpen(true);
  }

  function openEditDialog(row: HrIndexRow) {
    setEditing(row);
    setTitle(row.title);
    setRowNumber(row.rowNumber !== null ? String(row.rowNumber) : "");
    setDistrictCode(row.districtCode ?? "");
    setDistrictName(row.districtName ?? "");
    setUnit(row.unit);
    setAllocatedValue(String(row.allocatedValue));
    setUsedValue(String(row.usedValue));
    setChangeRequestValue(String(row.changeRequestValue));
    setNotes(row.notes ?? "");
    setFormErrors({});
    setFormOpen(true);
  }

  function handleSaveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errs: Record<string, string> = {};
    const cleanTitle = normalizePersianText(title);
    if (cleanTitle.length < 2) {
      errs.title = "عنوان شاخص باید حداقل ۲ کاراکتر باشد.";
    }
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

  const columns: DataColumn<HrIndexRow>[] = [
    {
      key: "rowNumber",
      header: "ردیف",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-500">
          {row.rowNumber !== null ? formatValue(row.rowNumber) : "—"}
        </span>
      ),
    },
    {
      key: "title",
      header: "عنوان شاخص",
      render: (row) => (
        <div className="min-w-[220px]">
          <p className="font-medium text-slate-800">{row.title}</p>
          {row.notes ? (
            <p className="mt-0.5 text-[11px] text-slate-500">{row.notes}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "unit",
      header: "واحد سنجش",
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {HR_INDEX_UNIT_LABELS[row.unit]}
        </span>
      ),
    },
    {
      key: "allocatedValue",
      header: "مقدار مصوب",
      render: (row) => (
        <span dir="ltr" className="inline-block font-semibold text-slate-900">
          {formatValue(row.allocatedValue)}
        </span>
      ),
    },
    {
      key: "usedValue",
      header: "استفاده‌شده",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-700">
          {formatValue(row.usedValue)}
        </span>
      ),
    },
    {
      key: "remainingValue",
      header: "مانده",
      render: (row) => (
        <span
          dir="ltr"
          className={`inline-block font-semibold ${
            row.remainingValue < 0
              ? "text-rose-700"
              : row.remainingValue > 0
                ? "text-sky-800"
                : "text-slate-500"
          }`}
        >
          {signedValue(row.remainingValue)}
        </span>
      ),
    },
    {
      key: "changeRequestValue",
      header: "درخواست تغییر",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {formatValue(row.changeRequestValue)}
        </span>
      ),
    },
    {
      key: "status",
      header: "وضعیت",
      render: (row) => <StatusBadge status={row.status} />,
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "عملیات",
            render: (row: HrIndexRow) => (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`ویرایش ${row.title}`}
                  onClick={() => openEditDialog(row)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-50"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  ویرایش
                </button>
                <button
                  type="button"
                  aria-label={`حذف ${row.title}`}
                  onClick={() => setDeleting(row)}
                  className="inline-flex items-center rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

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
                  router.push(`/reports/indexes?year=${encodeURIComponent(nextYear)}`)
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
              <Button
                type="button"
                variant="filled"
                size="sm"
                onClick={openCreateDialog}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                شاخص جدید
              </Button>
            </>
          ) : null}
        </div>
      </header>

      {/* Summary KPIs — strictly separating نفر vs ساعت */}
      <section aria-label="خلاصه شاخص‌ها" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      {/* Filter Bar */}
      <section aria-label="فیلتر شاخص‌ها" className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl p-3">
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

      {/* Data Table / Mobile Cards */}
      <section aria-label="فهرست شاخص‌های نیروی انسانی" className="min-w-0">
        <ResponsiveDataView
          columns={columns}
          rows={filteredRows}
          cardListLabel="شاخص‌های نیروی انسانی"
          getRowKey={(row) => row.id}
          emptyState="هیچ ردیف شاخصی مطابق فیلترها پیدا نشد."
          renderCard={(row) => (
            <article className="glass-panel space-y-2 rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {row.rowNumber !== null ? (
                    <span dir="ltr" className="me-1.5 inline-block text-xs text-slate-400">
                      #{formatValue(row.rowNumber)}
                    </span>
                  ) : null}
                  {row.title}
                </p>
                <StatusBadge status={row.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                <div>
                  <span className="block text-[10px] text-slate-400">مصوب ({HR_INDEX_UNIT_LABELS[row.unit]})</span>
                  <span dir="ltr" className="inline-block font-semibold text-slate-900">
                    {formatValue(row.allocatedValue)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">استفاده‌شده</span>
                  <span dir="ltr" className="inline-block">
                    {formatValue(row.usedValue)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">مانده</span>
                  <span
                    dir="ltr"
                    className={`inline-block font-semibold ${
                      row.remainingValue < 0 ? "text-rose-700" : "text-sky-800"
                    }`}
                  >
                    {signedValue(row.remainingValue)}
                  </span>
                </div>
              </div>
              {canEdit ? (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditDialog(row)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-800"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(row)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    حذف
                  </button>
                </div>
              ) : null}
            </article>
          )}
        />
      </section>

      {/* Create / Edit Dialog */}
      <FormDialog
        open={formOpen}
        onOpenChange={(next) => {
          setFormOpen(next);
          if (!next) setFormErrors({});
        }}
        title={editing ? "ویرایش شاخص نیروی انسانی" : "ثبت شاخص جدید"}
        size="md"
      >
        <form onSubmit={handleSaveSubmit} noValidate className="space-y-3">
          {formErrors.form ? <FieldError message={formErrors.form} /> : null}

          <div className="space-y-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">عنوان شاخص</span>
              <Input
                value={title}
                onValueChange={(val) => {
                  setTitle(val);
                  if (formErrors.title) setFormErrors((p) => ({ ...p, title: "" }));
                }}
                placeholder="مثلاً مشاور مدارس (نفر)"
                aria-invalid={Boolean(formErrors.title)}
              />
            </label>
            <FieldError message={formErrors.title} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">واحد سنجش</span>
              <Select
                aria-label="واحد سنجش"
                items={UNIT_SELECT_ITEMS}
                value={unit}
                onValueChange={(v) => setUnit(v === "hour" ? "hour" : "person")}
                size="sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">شماره ردیف</span>
              <Input
                dir="ltr"
                value={rowNumber}
                onValueChange={setRowNumber}
                placeholder="1"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">کد منطقه</span>
              <Input
                dir="ltr"
                value={districtCode}
                onValueChange={setDistrictCode}
                placeholder="اختیاری"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">نام منطقه</span>
              <Input
                value={districtName}
                onValueChange={setDistrictName}
                placeholder="اختیاری"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-700">مقدار مصوب</span>
                <Input
                  dir="ltr"
                  value={allocatedValue}
                  onValueChange={setAllocatedValue}
                  aria-invalid={Boolean(formErrors.allocatedValue)}
                />
              </label>
              <FieldError message={formErrors.allocatedValue} />
            </div>
            <div className="space-y-1">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-700">استفاده‌شده</span>
                <Input
                  dir="ltr"
                  value={usedValue}
                  onValueChange={setUsedValue}
                  aria-invalid={Boolean(formErrors.usedValue)}
                />
              </label>
              <FieldError message={formErrors.usedValue} />
            </div>
            <div className="space-y-1">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-700">درخواست تغییر</span>
                <Input
                  dir="ltr"
                  value={changeRequestValue}
                  onValueChange={setChangeRequestValue}
                  aria-invalid={Boolean(formErrors.changeRequestValue)}
                />
              </label>
              <FieldError message={formErrors.changeRequestValue} />
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">یادداشت (اختیاری)</span>
            <Input
              value={notes}
              onValueChange={setNotes}
              placeholder="توضیح تکمیلی…"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              onClick={() => setFormOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="filled" loading={isPending}>
              {editing ? "ذخیره تغییرات" : "ثبت شاخص"}
            </Button>
          </div>
        </form>
      </FormDialog>

      {/* Import Dialog */}
      <FormDialog
        open={importOpen}
        onOpenChange={(next) => {
          setImportOpen(next);
          if (!next) setImportError("");
        }}
        title="ورود شاخص‌ها از فایل"
        size="md"
      >
        <form onSubmit={handleImportSubmit} noValidate className="space-y-3">
          <p className="text-xs leading-5 text-slate-600">
            می‌توانید فایل خروجی اکسل سامانه یا فایل JSON شاخص‌ها (فرمت‌های{" "}
            <span dir="ltr" className="inline-block font-mono">
              .xlsx, .xls, .csv, .json
            </span>
            ) را بارگذاری کنید. همه ردیف‌ها از جمله ردیف‌های صفر حفظ و به‌روزرسانی می‌شوند.
          </p>
          <input
            type="file"
            name="file"
            accept=".xlsx,.xls,.csv,.json"
            className="block w-full rounded-xl border border-slate-200 bg-white/80 p-2 text-xs text-slate-700"
          />
          {importError ? <FieldError message={importError} /> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              onClick={() => setImportOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="filled" loading={isPending}>
              بارگذاری و ذخیره
            </Button>
          </div>
        </form>
      </FormDialog>

      {/* Delete Confirmation Dialog */}
      <FormDialog
        open={Boolean(deleting)}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="حذف ردیف شاخص"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs leading-6 text-slate-600">
            آیا از حذف ردیف شاخص{" "}
            <strong className="text-slate-900">{deleting?.title}</strong>{" "}
            اطمینان دارید؟
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="glass"
              onClick={() => setDeleting(null)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="filled"
              loading={isPending}
              onClick={handleDeleteConfirm}
            >
              تأیید حذف
            </Button>
          </div>
        </div>
      </FormDialog>
    </main>
  );
}
