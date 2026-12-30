"use client";

import type { FormEvent } from "react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import type {
  HrIndexQuotaScope,
  HrIndexRow,
  HrIndexUnit,
} from "@/modules/hr-indexes/shared";
import { QUOTA_SCOPE_SELECT_ITEMS, UNIT_SELECT_ITEMS } from "./hr-index-shared";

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
  effectiveRatio: string;
  quotaScope: HrIndexQuotaScope;
  linkedRoleTypes: string[];
  linkedPositionIds: string[];
  positions: readonly { id: string; title: string }[];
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
      | "effectiveRatio"
      | "quotaScope"
      | "notes",
    value: string
  ) => void;
  onToggleRole: (role: string) => void;
  onTogglePosition: (id: string) => void;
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
  effectiveRatio,
  quotaScope,
  linkedRoleTypes,
  linkedPositionIds,
  positions,
  notes,
  formErrors,
  onOpenChange,
  onChange,
  onToggleRole,
  onTogglePosition,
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

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">
                درصد مجوز مؤثر (۰–۱۰۰)
              </span>
              <Input
                dir="ltr"
                value={effectiveRatio}
                onValueChange={(val) => onChange("effectiveRatio", val)}
                placeholder="80"
                aria-invalid={Boolean(formErrors.effectiveRatio)}
              />
            </label>
            <FieldError message={formErrors.effectiveRatio} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700">دامنه اعمال</span>
            <Select
              aria-label="دامنه اعمال"
              items={QUOTA_SCOPE_SELECT_ITEMS}
              value={quotaScope}
              onValueChange={(v) => onChange("quotaScope", v)}
              size="sm"
            />
          </label>
        </div>

        <div className="space-y-1.5 rounded-xl border border-slate-200/70 bg-white/50 p-2.5">
          <p className="text-xs font-medium text-slate-700">نقش‌های متصل (اختیاری)</p>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_TYPES.map((role) => {
              const checked = linkedRoleTypes.includes(role);
              return (
                <label
                  key={role}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 ${
                    checked
                      ? "bg-sky-50 font-medium text-sky-800 ring-sky-300"
                      : "bg-white text-slate-600 ring-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleRole(role)}
                    className="h-3 w-3 rounded border-slate-300 text-sky-700"
                  />
                  {ROLE_TYPE_LABELS[role] ?? role}
                </label>
              );
            })}
          </div>
        </div>

        {positions.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-slate-200/70 bg-white/50 p-2.5">
            <p className="text-xs font-medium text-slate-700">
              سمت‌های متصل دقیق (اختیاری — اولویت بالاتر از نقش)
            </p>
            <div className="grid max-h-36 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
              {positions.map((pos) => {
                const checked = linkedPositionIds.includes(pos.id);
                return (
                  <label
                    key={pos.id}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] ${
                      checked
                        ? "bg-sky-50 font-medium text-sky-800"
                        : "text-slate-700 hover:bg-white/80"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onTogglePosition(pos.id)}
                      className="h-3 w-3 rounded border-slate-300 text-sky-700"
                    />
                    <span className="truncate">{pos.title}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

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
