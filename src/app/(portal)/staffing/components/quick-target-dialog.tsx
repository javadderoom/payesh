"use client";

import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import type { StaffCandidateItem } from "@/modules/staffing/matcher";

export function QuickTargetDialog({
  editingTarget,
  academicYearTitle,
  hoursInput,
  reasonInput,
  error,
  pending,
  reductionReasons,
  onClose,
  onHoursChange,
  onReasonChange,
  onSave,
}: {
  editingTarget: StaffCandidateItem | null;
  academicYearTitle: string;
  hoursInput: string;
  reasonInput: string;
  error: string;
  pending: boolean;
  reductionReasons: readonly { value: string; label: string }[];
  onClose: () => void;
  onHoursChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
    <FormDialog
      open={Boolean(editingTarget)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="ویرایش سریع موظفی سالانه"
      description={
        editingTarget
          ? `${editingTarget.fullName} · سال ${academicYearTitle}`
          : undefined
      }
    >
      <div className="space-y-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-700">
            سقف موظفی هفتگی (ساعت)
          </span>
          <Input
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            value={hoursInput}
            onValueChange={onHoursChange}
            size="lg"
          />
        </label>

        {reductionReasons.length > 0 ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-700">
              دلیل تغییر / تقلیل (اختیاری)
            </span>
            <Select
              items={[
                { value: "", label: "بدون توضیح" },
                ...reductionReasons,
              ]}
              value={reasonInput}
              onValueChange={onReasonChange}
              size="lg"
            />
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="filled"
            size="lg"
            disabled={pending}
            onClick={onSave}
          >
            {pending ? "در حال ذخیره…" : "ذخیره موظفی"}
          </Button>
          <Button type="button" variant="glass" size="lg" onClick={onClose}>
            انصراف
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
