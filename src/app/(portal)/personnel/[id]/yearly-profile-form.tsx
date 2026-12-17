"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input } from "glisse";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  saveYearlyProfileAction,
  type PersonnelActionState,
} from "./actions";

/** Yearly effective obligated hours of one person, without touching the default. */
export function YearlyProfileForm({
  personnelId,
  years,
  defaultYearId,
}: {
  personnelId: string;
  years: readonly { id: string; code: string; title: string }[];
  defaultYearId?: string;
}) {
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(saveYearlyProfileAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("موظفی سالانه ذخیره شد.");
      formRef.current?.reset();
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  const yearItems = years.map((year) => ({
    value: year.id,
    label: `${year.code} · ${year.title}`,
  }));

  return (
    <form
      ref={formRef}
      action={formAction}
      className="glass-panel flex flex-col gap-3 rounded-2xl p-4"
    >
      <h3 className="text-sm font-semibold text-slate-800">ثبت موظفی سالانه</h3>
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

      <Button
        type="submit"
        variant="filled"
        size="lg"
        loading={pending}
        className="self-start"
      >
        ذخیره موظفی
      </Button>
    </form>
  );
}
