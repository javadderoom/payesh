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
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizeDigits } from "@/core/normalization";
import {
  saveYearlyProfileAction,
  type PersonnelActionState,
} from "./actions";

/** Trigger button + glass popup for setting yearly effective obligated hours. */
export function YearlyProfileForm({
  personnelId,
  years,
  defaultYearId,
  reductionReasons = [],
}: {
  personnelId: string;
  years: readonly { id: string; code: string; title: string }[];
  defaultYearId?: string;
  reductionReasons?: readonly { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(saveYearlyProfileAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("موظفی سالانه ذخیره شد.");
      formRef.current?.reset();
      setFieldErrors({});
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) setFieldErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const raw = normalizeDigits(String(data.get("obligatedHoursTarget") ?? "").trim());
    const errors: Record<string, string> = {};
    if (!raw) {
      errors.obligatedHoursTarget = "ساعات موظفی مؤثر الزامی است.";
    } else {
      const hours = Number(raw);
      if (Number.isNaN(hours) || hours < 0 || hours > 60) {
        errors.obligatedHoursTarget = "ساعات موظفی باید عددی بین ۰ تا ۶۰ باشد.";
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      form.querySelector<HTMLElement>('[name="obligatedHoursTarget"]')?.focus();
      return;
    }
    setFieldErrors({});
    startTransition(() => {
      formAction(data);
    });
  }

  const yearItems = years.map((year) => ({
    value: year.id,
    label: `${year.code} · ${year.title}`,
  }));

  return (
    <>
      <Button
        type="button"
        variant="glass"
        size="md"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        ثبت موظفی سالانه
      </Button>

      <FormDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="ثبت موظفی سالانه"
        description="تنظیم ساعات موظفی مؤثر برای یک سال تحصیلی بدون تغییر موظفی پیش‌فرض پرونده."
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="personnelId" value={personnelId} />

          <ResponsiveFormGrid>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                سال تحصیلی
              </span>
              <Select
                name="academicYearId"
                items={yearItems}
                defaultValue={defaultYearId ?? years[0]?.id}
                size="lg"
              />
            </label>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  ساعات موظفی مؤثر
                </span>
                <Input
                  name="obligatedHoursTarget"
                  type="number"
                  min={0}
                  max={60}
                  step="0.5"
                  dir="ltr"
                  aria-invalid={
                    fieldErrors.obligatedHoursTarget ? "true" : undefined
                  }
                  aria-describedby={
                    fieldErrors.obligatedHoursTarget
                      ? "obligatedHoursTarget-error"
                      : undefined
                  }
                  onValueChange={() =>
                    setFieldErrors((prev) =>
                      prev.obligatedHoursTarget ? {} : prev
                    )
                  }
                  placeholder="مثلاً 24"
                  size="lg"
                />
              </label>
              <FieldError
                id="obligatedHoursTarget-error"
                message={fieldErrors.obligatedHoursTarget}
              />
            </div>
          </ResponsiveFormGrid>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              دلیل کاهش (اختیاری)
            </span>
            {reductionReasons.length > 0 ? (
              <Select
                name="reductionReason"
                items={[
                  { value: "", label: "بدون دلیل کاهش" },
                  ...reductionReasons,
                ]}
                defaultValue=""
                searchable
                size="lg"
              />
            ) : (
              <Input name="reductionReason" size="lg" />
            )}
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => handleOpenChange(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="filled" size="lg" loading={pending}>
              ذخیره موظفی
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
