"use client";

import type { FormEvent } from "react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import type { HrIndexRow, HrIndexUnit } from "@/modules/hr-indexes/shared";
import { UNIT_SELECT_ITEMS } from "./hr-index-shared";

export interface HrIndexFormDialogProps {
  open: boolean;
  editing: HrIndexRow | null;
  isPending: boolean;
  title: string;
  rowNumber: string;
  districtCode: string;
  districtName: string;
  unit: HrIndexUnit;
  allocatedValue: string;
  usedValue: string;
  changeRequestValue: string;
  notes: string;
  formErrors: Record<string, string>;
  onOpenChange: (open: boolean) => void;
  onChange: (
    field:
      | "title"
      | "rowNumber"
      | "districtCode"
      | "districtName"
      | "unit"
      | "allocatedValue"
      | "usedValue"
      | "changeRequestValue"
      | "notes",
    value: string
  ) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function HrIndexFormDialog({
  open,
  editing,
  isPending,
  title,
  rowNumber,
  districtCode,
  districtName,
  unit,
  allocatedValue,
  usedValue,
  changeRequestValue,
  notes,
  formErrors,
  onOpenChange,
  onChange,
  onSubmit,
}: HrIndexFormDialogProps) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "ویرایش شاخص نیروی انسانی" : "ثبت شاخص جدید"}
      size="md"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        {formErrors.form ? <FieldError message={formErrors.form} /> : null}

        <div className="space-y-1">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">عنوان شاخص</span>
            <Input
              value={title}
              onValueChange={(val) => onChange("title", val)}
              placeholder="مثلاً مشاور مدارس (نفر)"
              aria-invalid={Boolean(formErrors.title)}
            />
          </label>
          <FieldError message={formErrors.title} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">واحد سنجش</span>
            <Select
              aria-label="واحد سنجش"
              items={UNIT_SELECT_ITEMS}
              value={unit}
              onValueChange={(v) => onChange("unit", v === "hour" ? "hour" : "person")}
              size="sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">شماره ردیف</span>
            <Input
              dir="ltr"
              value={rowNumber}
              onValueChange={(val) => onChange("rowNumber", val)}
              placeholder="1"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">کد منطقه</span>
            <Input
              dir="ltr"
              value={districtCode}
              onValueChange={(val) => onChange("districtCode", val)}
              placeholder="اختیاری"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">نام منطقه</span>
            <Input
              value={districtName}
              onValueChange={(val) => onChange("districtName", val)}
              placeholder="اختیاری"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">مقدار مصوب</span>
              <Input
                dir="ltr"
                value={allocatedValue}
                onValueChange={(val) => onChange("allocatedValue", val)}
                aria-invalid={Boolean(formErrors.allocatedValue)}
              />
            </label>
            <FieldError message={formErrors.allocatedValue} />
          </div>
          <div className="space-y-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">استفاده‌شده</span>
              <Input
                dir="ltr"
                value={usedValue}
                onValueChange={(val) => onChange("usedValue", val)}
                aria-invalid={Boolean(formErrors.usedValue)}
              />
            </label>
            <FieldError message={formErrors.usedValue} />
          </div>
          <div className="space-y-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">درخواست تغییر</span>
              <Input
                dir="ltr"
                value={changeRequestValue}
                onValueChange={(val) => onChange("changeRequestValue", val)}
                aria-invalid={Boolean(formErrors.changeRequestValue)}
              />
            </label>
            <FieldError message={formErrors.changeRequestValue} />
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-700">یادداشت (اختیاری)</span>
          <Input
            value={notes}
            onValueChange={(val) => onChange("notes", val)}
            placeholder="توضیح تکمیلی…"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="glass" onClick={() => onOpenChange(false)}>
            انصراف
          </Button>
          <Button type="submit" variant="filled" loading={isPending}>
            {editing ? "ذخیره تغییرات" : "ثبت شاخص"}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

export function HrIndexImportDialog({
  open,
  importError,
  isPending,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  importError: string;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="ورود شاخص‌ها از فایل"
      size="md"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <p className="text-xs leading-5 text-slate-600">
          می‌توانید فایل خروجی اکسل سامانه یا فایل JSON شاخص‌ها (فرمت‌های{" "}
          <span dir="ltr" className="inline-block font-mono">
            .xlsx, .xls, .csv, .json
          </span>
          ) را بارگذاری کنید. همه ردیف‌ها از جمله ردیف‌های صفر حفظ و به‌روزرسانی می‌شوند.
        </p>
        <input
          type="file"
          name="file"
          accept=".xlsx,.xls,.csv,.json"
          className="block w-full rounded-xl border border-slate-200 bg-white/80 p-2 text-xs text-slate-700"
        />
        {importError ? <FieldError message={importError} /> : null}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="glass" onClick={() => onOpenChange(false)}>
            انصراف
          </Button>
          <Button type="submit" variant="filled" loading={isPending}>
            بارگذاری و ذخیره
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

export function HrIndexDeleteDialog({
  target,
  isPending,
  onClose,
  onConfirm,
}: {
  target: HrIndexRow | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <FormDialog
      open={Boolean(target)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="حذف ردیف شاخص"
      size="md"
    >
      <div className="space-y-4">
        <p className="text-xs leading-6 text-slate-600">
          آیا از حذف ردیف شاخص{" "}
          <strong className="text-slate-900">{target?.title}</strong> اطمینان دارید؟
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="glass" onClick={onClose}>
            انصراف
          </Button>
          <Button
            type="button"
            variant="filled"
            loading={isPending}
            onClick={onConfirm}
          >
            تأیید حذف
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
