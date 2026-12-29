"use client";

import type { FormEvent } from "react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";

export function SaveReportDialog({
  open,
  title,
  description,
  shared,
  error,
  isPending,
  onOpenChange,
  onTitleChange,
  onDescriptionChange,
  onSharedChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description: string;
  shared: boolean;
  error: string;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onSharedChange: (checked: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="ذخیره قالب گزارش">
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">عنوان گزارش</span>
            <Input
              value={title}
              onValueChange={onTitleChange}
              placeholder="مثلاً تراز کسری مدارس ابتدایی"
              size="lg"
              aria-invalid={Boolean(error)}
            />
          </label>
          <FieldError message={error} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">توضیح (اختیاری)</span>
          <Input
            value={description}
            onValueChange={onDescriptionChange}
            size="lg"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={shared}
            onChange={(event) => onSharedChange(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-700"
          />
          اشتراک‌گذاری با سایر کاربران مجاز
        </label>
        <Button type="submit" variant="filled" size="lg" loading={isPending}>
          ذخیره قالب
        </Button>
      </form>
    </FormDialog>
  );
}
