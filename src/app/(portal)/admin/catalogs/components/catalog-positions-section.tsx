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
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { normalizeDigits } from "@/core/normalization";
import {
  savePositionAction,
  togglePositionActiveAction,
  type CatalogActionState,
} from "../actions";
import {
  numberFa,
  ROLE_ITEMS,
  StatusPill,
  type CatalogPosition,
} from "./catalog-shared";

export function PositionDialog({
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

export function CatalogPositionsTable({
  rows,
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
}: {
  rows: CatalogPosition[];
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit: (pos: CatalogPosition) => void;
}) {
  const [togglingId, setTogglingId] = useState<string | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-slate-200/70 text-xs text-slate-500">
              <th className="px-3 py-2 font-medium">عنوان سمت</th>
              <th className="px-3 py-2 font-medium">نقش سیستمی</th>
              <th className="px-3 py-2 font-medium">موظفی</th>
              <th className="px-3 py-2 font-medium">وضعیت</th>
              <th className="px-3 py-2 font-medium">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100/80">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                  سمتی مطابق فیلتر پیدا نشد.
                </td>
              </tr>
            ) : (
              rows.map((pos) => (
                <tr key={pos.id}>
                  <td className="px-3 py-2 font-medium text-slate-800">{pos.title}</td>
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
                        onClick={() => onEdit(pos)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        ویرایش
                      </button>
                      <button
                        type="button"
                        disabled={togglingId === pos.id}
                        onClick={() => {
                          setTogglingId(pos.id);
                          startTransition(async () => {
                            try {
                              const res = await togglePositionActiveAction(
                                pos.id,
                                !pos.isActive
                              );
                              if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                            } finally {
                              setTogglingId((cur) => (cur === pos.id ? null : cur));
                            }
                          });
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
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
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </>
  );
}
