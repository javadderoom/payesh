"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Pencil } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ClientPagination } from "@/components/ui/pagination-controls";
import { toast } from "@/components/ui/toast";
import {
  getCatalogCategoryMeta,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import {
  saveCatalogItemAction,
  toggleCatalogItemActiveAction,
  type CatalogActionState,
} from "../actions";
import { numberFa, StatusPill, type CatalogLookupItem } from "./catalog-shared";

export function LookupItemDialog({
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

export function CatalogLookupsTable({
  rows,
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
}: {
  rows: CatalogLookupItem[];
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit: (item: CatalogLookupItem) => void;
}) {
  const [togglingId, setTogglingId] = useState<string | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-slate-200/70 text-xs text-slate-500">
              <th className="px-3 py-2 font-medium">عنوان نمایشی</th>
              <th className="px-3 py-2 font-medium">ترتیب</th>
              <th className="px-3 py-2 font-medium">وضعیت</th>
              <th className="px-3 py-2 font-medium">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100/80">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                  آیتمی در این دسته‌بندی ثبت نشده است.
                </td>
              </tr>
            ) : (
              rows.map((item) => (
                <tr key={item.id}>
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
                        onClick={() => onEdit(item)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        ویرایش
                      </button>
                      {!item.isSystem ? (
                        <button
                          type="button"
                          disabled={togglingId === item.id}
                          onClick={() => {
                            setTogglingId(item.id);
                            startTransition(async () => {
                              try {
                                const res = await toggleCatalogItemActiveAction(
                                  item.id,
                                  !item.isActive
                                );
                                if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                              } finally {
                                setTogglingId((cur) => (cur === item.id ? null : cur));
                              }
                            });
                          }}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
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
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </>
  );
}
