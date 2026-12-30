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
  saveDisciplineAction,
  toggleDisciplineActiveAction,
  type CatalogActionState,
} from "../actions";
import { StatusPill, type CatalogDiscipline } from "./catalog-shared";

export function DisciplineDialog({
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

export function CatalogDisciplinesTable({
  rows,
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
}: {
  rows: CatalogDiscipline[];
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit: (disc: CatalogDiscipline) => void;
}) {
  const [togglingId, setTogglingId] = useState<string | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-slate-200/70 text-xs text-slate-500">
              <th className="px-3 py-2 font-medium">نام رشته</th>
              <th className="px-3 py-2 font-medium">نام‌های جایگزین</th>
              <th className="px-3 py-2 font-medium">وضعیت</th>
              <th className="px-3 py-2 font-medium">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100/80">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                  رشته‌ای مطابق فیلتر پیدا نشد.
                </td>
              </tr>
            ) : (
              rows.map((disc) => (
                <tr key={disc.id}>
                  <td className="px-3 py-2 font-medium text-slate-800">{disc.name}</td>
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
                        onClick={() => onEdit(disc)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        ویرایش
                      </button>
                      <button
                        type="button"
                        disabled={togglingId === disc.id}
                        onClick={() => {
                          setTogglingId(disc.id);
                          startTransition(async () => {
                            try {
                              const res = await toggleDisciplineActiveAction(
                                disc.id,
                                !disc.isActive
                              );
                              if (!res.ok) toast.error(res.error ?? "خطا در تغییر وضعیت.");
                            } finally {
                              setTogglingId((cur) => (cur === disc.id ? null : cur));
                            }
                          });
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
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
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </>
  );
}
