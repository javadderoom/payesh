"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CalendarDays,
  FolderCog,
  GraduationCap,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ClientPagination } from "@/components/ui/pagination-controls";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  CATALOG_CATEGORIES,
  type CatalogCategoryKey,
  getCatalogCategoryMeta,
} from "@/modules/catalogs/categories";
import {
  createAcademicYearAction,
  saveCatalogItemAction,
  saveDisciplineAction,
  savePositionAction,
  syncCatalogItemsAction,
  toggleCatalogItemActiveAction,
  toggleDisciplineActiveAction,
  togglePositionActiveAction,
  type CatalogActionState,
} from "./actions";
import { SetCurrentYearButton } from "./set-current-year-button";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });

export interface CatalogAcademicYear {
  id: string;
  code: string;
  title: string;
  isCurrent: boolean;
}

export interface CatalogPosition {
  id: string;
  code: string;
  title: string;
  roleType: string;
  defaultObligatedHours: string;
  requiresDiscipline: boolean;
  isActive: boolean;
}

export interface CatalogDiscipline {
  id: string;
  code: string;
  name: string;
  aliases: string[];
  isActive: boolean;
}

export interface CatalogLookupItem {
  id: string;
  category: string;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
}

export interface CatalogsWorkspaceProps {
  years: CatalogAcademicYear[];
  positions: CatalogPosition[];
  disciplines: CatalogDiscipline[];
  items: CatalogLookupItem[];
}

type TabKey = "years" | "positions" | "disciplines" | "lookups";

const ROLE_ITEMS = ROLE_TYPES.map((role) => ({
  value: role,
  label: ROLE_TYPE_LABELS[role] ?? role,
}));

const STATUS_FILTER_ITEMS = [
  { value: "all", label: "همه وضعیت‌ها" },
  { value: "active", label: "فقط فعال" },
  { value: "inactive", label: "فقط غیرفعال" },
];

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
          : "bg-slate-100 text-slate-500 ring-slate-200"
      }`}
    >
      {active ? "فعال" : "غیرفعال"}
    </span>
  );
}

function AcademicYearDialog() {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<CatalogActionState, FormData>(
    createAcademicYearAction,
    { ok: false }
  );

  useEffect(() => {
    if (state.ok && state.timestamp) {
      toast.success(state.message ?? "سال تحصیلی ثبت شد.");
      setErrors({});
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = normalizeDigits(String(data.get("code") ?? "").trim());
    const title = String(data.get("title") ?? "").trim();
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{4}$/.test(code)) {
      next.code = "کد سال تحصیلی باید در قالب 1405-1406 باشد.";
    }
    if (title.length < 2) {
      next.title = "عنوان سال تحصیلی الزامی است.";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  return (
    <>
      <Button
        type="button"
        variant="filled"
        size="md"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        سال تحصیلی جدید
      </Button>
      <FormDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setErrors({});
        }}
        title="افزودن سال تحصیلی"
      >
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">کد سال تحصیلی</span>
              <Input
                name="code"
                dir="ltr"
                placeholder="1406-1407"
                size="lg"
                aria-invalid={Boolean(errors.code)}
                onValueChange={() => setErrors((p) => ({ ...p, code: "" }))}
              />
            </label>
            <FieldError message={errors.code} />
          </div>
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">عنوان</span>
              <Input
                name="title"
                placeholder="سال تحصیلی ۱۴۰۶-۱۴۰۷"
                size="lg"
                aria-invalid={Boolean(errors.title)}
                onValueChange={() => setErrors((p) => ({ ...p, title: "" }))}
              />
            </label>
            <FieldError message={errors.title} />
          </div>
          <Button type="submit" variant="filled" size="lg" loading={pending}>
            ثبت سال تحصیلی
          </Button>
        </form>
      </FormDialog>
    </>
  );
}

function PositionDialog({
  editing,
  open,
  onOpenChange,
}: {
  editing: CatalogPosition | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<CatalogActionState, FormData>(
    savePositionAction,
    { ok: false }
  );
  // `onOpenChange` is a fresh function on every parent render; handle each
  // action result once so reopening the dialog never replays an old success.
  const handledStateRef = useRef<CatalogActionState | null>(null);

  useEffect(() => {
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
    if (state.ok && state.timestamp) {
      toast.success(state.message ?? "ذخیره شد.");
      setErrors({});
      onOpenChange(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, onOpenChange]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = String(data.get("code") ?? "").trim();
    const title = String(data.get("title") ?? "").trim();
    const hours = Number(normalizeDigits(String(data.get("defaultObligatedHours") ?? "")));
    const next: Record<string, string> = {};
    if (!editing && code.length < 2) {
      next.code = "کد سمت باید حداقل ۲ کاراکتر باشد.";
    }
    if (title.length < 2) {
      next.title = "عنوان سمت باید حداقل ۲ کاراکتر باشد.";
    }
    if (!Number.isFinite(hours) || hours < 0 || hours > 60) {
      next.defaultObligatedHours = "ساعت موظفی باید بین ۰ تا ۶۰ باشد.";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setErrors({});
      }}
      title={editing ? `ویرایش سمت: ${editing.title}` : "افزودن سمت جدید"}
    >
      <form
        key={editing?.id ?? "new-pos"}
        onSubmit={onSubmit}
        noValidate
        className="space-y-3"
      >
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        {!editing ? (
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">کد سمت (انگلیسی)</span>
              <Input
                name="code"
                dir="ltr"
                placeholder="e.g. lab_assistant"
                size="lg"
                aria-invalid={Boolean(errors.code)}
                onValueChange={() => setErrors((p) => ({ ...p, code: "" }))}
              />
            </label>
            <FieldError message={errors.code} />
          </div>
        ) : null}
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">عنوان سمت</span>
            <Input
              name="title"
              defaultValue={editing?.title ?? ""}
              size="lg"
              aria-invalid={Boolean(errors.title)}
              onValueChange={() => setErrors((p) => ({ ...p, title: "" }))}
            />
          </label>
          <FieldError message={errors.title} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">نوع نقش سیستمی</span>
          <Select
            name="roleType"
            items={ROLE_ITEMS}
            defaultValue={editing?.roleType ?? "teacher"}
            size="lg"
          />
        </label>
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">ساعت موظفی پیش‌فرض</span>
            <Input
              name="defaultObligatedHours"
              dir="ltr"
              inputMode="decimal"
              defaultValue={editing ? String(Number(editing.defaultObligatedHours)) : "24"}
              size="lg"
              aria-invalid={Boolean(errors.defaultObligatedHours)}
              onValueChange={() =>
                setErrors((p) => ({ ...p, defaultObligatedHours: "" }))
              }
            />
          </label>
          <FieldError message={errors.defaultObligatedHours} />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            name="requiresDiscipline"
            defaultChecked={editing?.requiresDiscipline ?? false}
            className="h-4 w-4 rounded border-slate-300 text-sky-700"
          />
          نیازمند تعیین رشته تدریس است
        </label>
        <Button type="submit" variant="filled" size="lg" loading={pending}>
          {editing ? "ذخیره تغییرات" : "ثبت سمت"}
        </Button>
      </form>
    </FormDialog>
  );
}

function DisciplineDialog({
  editing,
  open,
  onOpenChange,
}: {
  editing: CatalogDiscipline | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<CatalogActionState, FormData>(
    saveDisciplineAction,
    { ok: false }
  );
  const handledStateRef = useRef<CatalogActionState | null>(null);

  useEffect(() => {
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
    if (state.ok && state.timestamp) {
      toast.success(state.message ?? "ذخیره شد.");
      setErrors({});
      onOpenChange(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, onOpenChange]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = String(data.get("code") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const next: Record<string, string> = {};
    if (!editing && code.length < 2) {
      next.code = "کد رشته باید حداقل ۲ کاراکتر باشد.";
    }
    if (!name) {
      next.name = "نام رشته تدریس الزامی است.";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setErrors({});
      }}
      title={editing ? `ویرایش رشته: ${editing.name}` : "افزودن رشته تدریس"}
    >
      <form
        key={editing?.id ?? "new-disc"}
        onSubmit={onSubmit}
        noValidate
        className="space-y-3"
      >
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        {!editing ? (
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">کد رشته</span>
              <Input
                name="code"
                dir="ltr"
                placeholder="e.g. MATH"
                size="lg"
                aria-invalid={Boolean(errors.code)}
                onValueChange={() => setErrors((p) => ({ ...p, code: "" }))}
              />
            </label>
            <FieldError message={errors.code} />
          </div>
        ) : null}
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">نام رشته</span>
            <Input
              name="name"
              defaultValue={editing?.name ?? ""}
              size="lg"
              aria-invalid={Boolean(errors.name)}
              onValueChange={() => setErrors((p) => ({ ...p, name: "" }))}
            />
          </label>
          <FieldError message={errors.name} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            نام‌های جایگزین (جدا‌شده با ویرگول)
          </span>
          <Input
            name="aliases"
            defaultValue={editing?.aliases?.join("، ") ?? ""}
            placeholder="مثلاً ریاضیات، حسابان"
            size="lg"
          />
        </label>
        <Button type="submit" variant="filled" size="lg" loading={pending}>
          {editing ? "ذخیره تغییرات" : "ثبت رشته"}
        </Button>
      </form>
    </FormDialog>
  );
}

function LookupItemDialog({
  category,
  editing,
  open,
  onOpenChange,
}: {
  category: CatalogCategoryKey;
  editing: CatalogLookupItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<CatalogActionState, FormData>(
    saveCatalogItemAction,
    { ok: false }
  );
  const meta = getCatalogCategoryMeta(category);
  const handledStateRef = useRef<CatalogActionState | null>(null);

  useEffect(() => {
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
    if (state.ok && state.timestamp) {
      toast.success(state.message ?? "ذخیره شد.");
      setErrors({});
      onOpenChange(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, onOpenChange]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const label = String(data.get("label") ?? "").trim();
    if (!label) {
      setErrors({ label: "عنوان نمایشی الزامی است." });
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setErrors({});
      }}
      title={
        editing
          ? `ویرایش «${editing.label}»`
          : `افزودن به ${meta?.label ?? category}`
      }
    >
      <form
        key={editing?.id ?? `new-item-${category}`}
        onSubmit={onSubmit}
        noValidate
        className="space-y-3"
      >
        <input type="hidden" name="category" value={category} />
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        {!editing ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              کد / مقدار ذخیره‌شونده (اختیاری — در صورت خالی‌بودن همان عنوان)
            </span>
            <Input
              name="code"
              placeholder="مقدار یکتا در این دسته"
              size="lg"
            />
          </label>
        ) : (
          <p className="text-xs text-slate-500">
            مقدار ذخیره‌شونده:{" "}
            <span dir="ltr" className="inline-block font-mono text-slate-700">
              {editing.code}
            </span>
          </p>
        )}
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">عنوان نمایشی</span>
            <Input
              name="label"
              defaultValue={editing?.label ?? ""}
              size="lg"
              aria-invalid={Boolean(errors.label)}
              onValueChange={() => setErrors((p) => ({ ...p, label: "" }))}
            />
          </label>
          <FieldError message={errors.label} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">ترتیب نمایش</span>
          <Input
            name="sortOrder"
            type="number"
            dir="ltr"
            min={0}
            max={10000}
            defaultValue={String(editing?.sortOrder ?? 0)}
            size="lg"
          />
        </label>
        <Button type="submit" variant="filled" size="lg" loading={pending}>
          {editing ? "ذخیره تغییرات" : "ثبت مقدار"}
        </Button>
      </form>
    </FormDialog>
  );
}

/** Tabbed, searchable, paginated full-CRUD workspace for all system catalogs. */
export function CatalogsWorkspace({
  years,
  positions,
  disciplines,
  items,
}: CatalogsWorkspaceProps) {
  const [tab, setTab] = useState<TabKey>("years");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [category, setCategory] = useState<CatalogCategoryKey>("education_level");

  const [posDialogOpen, setPosDialogOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<CatalogPosition | null>(null);
  const [discDialogOpen, setDiscDialogOpen] = useState(false);
  const [editingDisc, setEditingDisc] = useState<CatalogDiscipline | null>(null);
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogLookupItem | null>(null);
  const [syncing, setSyncing] = useState(false);

  const normalizedQuery = normalizePersianText(query).toLowerCase();

  const filteredPositions = useMemo(
    () =>
      positions.filter((pos) => {
        if (statusFilter === "active" && !pos.isActive) return false;
        if (statusFilter === "inactive" && pos.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          pos.title.toLowerCase().includes(normalizedQuery) ||
          pos.code.toLowerCase().includes(normalizedQuery)
        );
      }),
    [positions, statusFilter, normalizedQuery]
  );

  const filteredDisciplines = useMemo(
    () =>
      disciplines.filter((disc) => {
        if (statusFilter === "active" && !disc.isActive) return false;
        if (statusFilter === "inactive" && disc.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          disc.name.toLowerCase().includes(normalizedQuery) ||
          disc.code.toLowerCase().includes(normalizedQuery) ||
          disc.aliases.some((alias) => alias.toLowerCase().includes(normalizedQuery))
        );
      }),
    [disciplines, statusFilter, normalizedQuery]
  );

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (item.category !== category) return false;
        if (statusFilter === "active" && !item.isActive) return false;
        if (statusFilter === "inactive" && item.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.code.toLowerCase().includes(normalizedQuery)
        );
      }),
    [items, category, statusFilter, normalizedQuery]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const activeCategoryMeta = getCatalogCategoryMeta(category);

  function switchTab(next: TabKey) {
    setTab(next);
    setQuery("");
    setStatusFilter("all");
    setPage(1);
  }

  function handleSync() {
    setSyncing(true);
    startTransition(async () => {
      const res = await syncCatalogItemsAction();
      setSyncing(false);
      if (res.ok) {
        toast.success(res.message ?? "همگام‌سازی انجام شد.");
      } else {
        toast.error(res.error ?? "همگام‌سازی ناموفق بود.");
      }
    });
  }

  const pagedPositions = filteredPositions.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  const pagedDisciplines = filteredDisciplines.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  const pagedItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: typeof CalendarDays }> = [
    { key: "years", label: "سال‌های تحصیلی", count: years.length, icon: CalendarDays },
    { key: "positions", label: "سمت‌ها", count: positions.length, icon: FolderCog },
    { key: "disciplines", label: "رشته‌های تدریس", count: disciplines.length, icon: GraduationCap },
    { key: "lookups", label: "مقادیر پایه", count: items.length, icon: ListChecks },
  ];

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="بخش‌های کاتالوگ"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(item.key)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                active
                  ? "bg-sky-700 text-white shadow-sm"
                  : "glass-panel text-slate-700 hover:bg-white/80"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-white/20 text-white" : "bg-slate-200/70 text-slate-600"
                }`}
              >
                {numberFa.format(item.count)}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "years" ? (
        <section className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">سال‌های تحصیلی</h2>
            <AcademicYearDialog />
          </div>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {years.map((year) => (
              <li
                key={year.id}
                className="glass-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm"
              >
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1.5 font-medium text-slate-800">
                    <span dir="ltr" className="inline-block">
                      {year.code}
                    </span>
                    {year.isCurrent ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
                        جاری
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-slate-500">{year.title}</p>
                </div>
                {year.isCurrent ? null : (
                  <SetCurrentYearButton academicYearId={year.id} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab !== "years" ? (
        <section className="glass-panel space-y-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {tab === "lookups" ? (
                <div className="w-60">
                  <Select
                    aria-label="دسته‌بندی مقادیر پایه"
                    items={CATALOG_CATEGORIES.map((cat) => ({
                      value: cat.key,
                      label: `${cat.label} (${numberFa.format(categoryCounts.get(cat.key) ?? 0)})`,
                    }))}
                    value={category}
                    onValueChange={(next) => {
                      setCategory(next as CatalogCategoryKey);
                      setPage(1);
                    }}
                    size="md"
                  />
                </div>
              ) : null}

              <div className="w-64 max-w-full">
                <Input
                  value={query}
                  onValueChange={(next) => {
                    setQuery(next);
                    setPage(1);
                  }}
                  placeholder="جستجو در نام یا کد…"
                  icon={<Search className="h-4 w-4" aria-hidden="true" />}
                  size="md"
                />
              </div>

              <div className="w-36">
                <Select
                  aria-label="فیلتر وضعیت"
                  items={STATUS_FILTER_ITEMS}
                  value={statusFilter}
                  onValueChange={(next) => {
                    setStatusFilter(next);
                    setPage(1);
                  }}
                  size="md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "lookups" ? (
                <Button
                  type="button"
                  variant="glass"
                  size="md"
                  loading={syncing}
                  onClick={handleSync}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  همگام‌سازی از داده‌های موجود
                </Button>
              ) : null}

              {tab === "positions" ? (
                <>
                  <Button
                    type="button"
                    variant="filled"
                    size="md"
                    onClick={() => {
                      setEditingPos(null);
                      setPosDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    افزودن سمت
                  </Button>
                  <PositionDialog
                    editing={editingPos}
                    open={posDialogOpen}
                    onOpenChange={(open) => {
                      setPosDialogOpen(open);
                      if (!open) setEditingPos(null);
                    }}
                  />
                </>
              ) : null}

              {tab === "disciplines" ? (
                <>
                  <Button
                    type="button"
                    variant="filled"
                    size="md"
                    onClick={() => {
                      setEditingDisc(null);
                      setDiscDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    افزودن رشته
                  </Button>
                  <DisciplineDialog
                    editing={editingDisc}
                    open={discDialogOpen}
                    onOpenChange={(open) => {
                      setDiscDialogOpen(open);
                      if (!open) setEditingDisc(null);
                    }}
                  />
                </>
              ) : null}

              {tab === "lookups" ? (
                <>
                  {!activeCategoryMeta?.lockCode ? (
                    <Button
                      type="button"
                      variant="filled"
                      size="md"
                      onClick={() => {
                        setEditingItem(null);
                        setItemDialogOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      افزودن مقدار
                    </Button>
                  ) : null}
                  <LookupItemDialog
                    category={category}
                    editing={editingItem}
                    open={itemDialogOpen}
                    onOpenChange={(open) => {
                      setItemDialogOpen(open);
                      if (!open) setEditingItem(null);
                    }}
                  />
                </>
              ) : null}
            </div>
          </div>

          {tab === "lookups" && activeCategoryMeta ? (
            <p className="text-xs text-slate-500">
              {activeCategoryMeta.description}
            </p>
          ) : null}

          {tab === "positions" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-xs text-slate-500">
                      <th className="px-3 py-2 font-medium">عنوان سمت</th>
                      <th className="px-3 py-2 font-medium">کد</th>
                      <th className="px-3 py-2 font-medium">نقش سیستمی</th>
                      <th className="px-3 py-2 font-medium">موظفی</th>
                      <th className="px-3 py-2 font-medium">وضعیت</th>
                      <th className="px-3 py-2 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/80">
                    {pagedPositions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                          سمتی مطابق فیلتر پیدا نشد.
                        </td>
                      </tr>
                    ) : (
                      pagedPositions.map((pos) => (
                        <tr key={pos.id} className="hover:bg-white/40">
                          <td className="px-3 py-2 font-medium text-slate-800">{pos.title}</td>
                          <td className="px-3 py-2">
                            <span dir="ltr" className="inline-block font-mono text-xs text-slate-600">
                              {pos.code}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-600">
                            {ROLE_TYPE_LABELS[pos.roleType] ?? pos.roleType}
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-700">
                            {numberFa.format(Number(pos.defaultObligatedHours))} ساعت
                          </td>
                          <td className="px-3 py-2">
                            <StatusPill active={pos.isActive} />
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPos(pos);
                                  setPosDialogOpen(true);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                ویرایش
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  startTransition(async () => {
                                    const res = await togglePositionActiveAction(
                                      pos.id,
                                      !pos.isActive
                                    );
                                    if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                                  })
                                }
                                className="text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                {pos.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ClientPagination
                page={page}
                totalItems={filteredPositions.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </>
          ) : null}

          {tab === "disciplines" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-xs text-slate-500">
                      <th className="px-3 py-2 font-medium">نام رشته</th>
                      <th className="px-3 py-2 font-medium">کد</th>
                      <th className="px-3 py-2 font-medium">نام‌های جایگزین</th>
                      <th className="px-3 py-2 font-medium">وضعیت</th>
                      <th className="px-3 py-2 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/80">
                    {pagedDisciplines.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                          رشته‌ای مطابق فیلتر پیدا نشد.
                        </td>
                      </tr>
                    ) : (
                      pagedDisciplines.map((disc) => (
                        <tr key={disc.id} className="hover:bg-white/40">
                          <td className="px-3 py-2 font-medium text-slate-800">{disc.name}</td>
                          <td className="px-3 py-2">
                            <span dir="ltr" className="inline-block font-mono text-xs text-slate-600">
                              {disc.code}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-500">
                            {disc.aliases.length > 0 ? disc.aliases.join("، ") : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <StatusPill active={disc.isActive} />
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDisc(disc);
                                  setDiscDialogOpen(true);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                ویرایش
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  startTransition(async () => {
                                    const res = await toggleDisciplineActiveAction(
                                      disc.id,
                                      !disc.isActive
                                    );
                                    if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                                  })
                                }
                                className="text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                {disc.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ClientPagination
                page={page}
                totalItems={filteredDisciplines.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </>
          ) : null}

          {tab === "lookups" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-xs text-slate-500">
                      <th className="px-3 py-2 font-medium">عنوان نمایشی</th>
                      <th className="px-3 py-2 font-medium">کد ذخیره‌شونده</th>
                      <th className="px-3 py-2 font-medium">ترتیب</th>
                      <th className="px-3 py-2 font-medium">وضعیت</th>
                      <th className="px-3 py-2 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/80">
                    {pagedItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                          آیتمی در این دسته‌بندی ثبت نشده است.
                        </td>
                      </tr>
                    ) : (
                      pagedItems.map((item) => (
                        <tr key={item.id} className="hover:bg-white/40">
                          <td className="px-3 py-2 font-medium text-slate-800">
                            <span className="inline-flex items-center gap-2">
                              <span>{item.label}</span>
                              {item.isSystem ? (
                                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                                  سیستمی
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <span dir="ltr" className="inline-block font-mono text-xs text-slate-600">
                              {item.code}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-600">
                            {numberFa.format(item.sortOrder)}
                          </td>
                          <td className="px-3 py-2">
                            <StatusPill active={item.isActive} />
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem(item);
                                  setItemDialogOpen(true);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                ویرایش
                              </button>
                              {!item.isSystem ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await toggleCatalogItemActiveAction(
                                        item.id,
                                        !item.isActive
                                      );
                                      if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                                    })
                                  }
                                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                                >
                                  {item.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ClientPagination
                page={page}
                totalItems={filteredItems.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
