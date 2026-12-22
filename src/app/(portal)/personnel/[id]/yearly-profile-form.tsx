"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  saveYearlyProfileAction,
  type PersonnelActionState,
} from "./actions";

/** Trigger button + glass popup for setting yearly effective obligated hours. */
export function YearlyProfileForm({
  personnelId,
  years,
  defaultYearId,
}: {
  personnelId: string;
  years: readonly { id: string; code: string; title: string }[];
  defaultYearId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(saveYearlyProfileAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("موظفی سالانه ذخیره شد.");
      formRef.current?.reset();
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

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
        onOpenChange={setOpen}
        title="ثبت موظفی سالانه"
        description="تنظیم ساعات موظفی مؤثر برای یک سال تحصیلی بدون تغییر موظفی پیش‌فرض پرونده."
      >
        <form ref={formRef} action={formAction} className="flex flex-col gap-3">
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
                required
                placeholder="مثلاً 24"
                size="lg"
              />
            </label>
          </ResponsiveFormGrid>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              دلیل کاهش (اختیاری)
            </span>
            <Input name="reductionReason" size="lg" />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => setOpen(false)}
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
