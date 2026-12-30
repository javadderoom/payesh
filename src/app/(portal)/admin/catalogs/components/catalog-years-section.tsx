"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import { normalizeDigits } from "@/core/normalization";
import { createAcademicYearAction, type CatalogActionState } from "../actions";
import { SetCurrentYearButton } from "../set-current-year-button";
import type { CatalogAcademicYear } from "./catalog-shared";

function AcademicYearDialog() {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<CatalogActionState, FormData>(
    createAcademicYearAction,
    { ok: false }
  );
  const handledStateRef = useRef<CatalogActionState | null>(null);

  useEffect(() => {
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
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
      <Button type="button" variant="filled" size="md" onClick={() => setOpen(true)}>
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

export function CatalogYearsSection({ years }: { years: CatalogAcademicYear[] }) {
  return (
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
  );
}
