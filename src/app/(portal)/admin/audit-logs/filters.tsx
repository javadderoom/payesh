"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input, Select } from "glisse";
import { FilterDrawer } from "@/components/ui/filter-drawer";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";

export const AUDIT_MODULES = [
  { value: "", label: "همه ماژول‌ها" },
  { value: "auth", label: "احراز هویت" },
  { value: "admin", label: "مدیریت" },
  { value: "catalogs", label: "کاتالوگ‌ها" },
  { value: "org_units", label: "واحدهای سازمانی" },
  { value: "personnel", label: "پرسنل" },
  { value: "reporting", label: "گزارش‌ها" },
];

export interface AuditFilterValues {
  module?: string;
  action?: string;
  from?: Date | null;
  to?: Date | null;
}

/** Module, action and Jalali date-range filters for the audit log viewer. */
export function AuditFilters({
  module = "",
  action = "",
  from = null,
  to = null,
}: AuditFilterValues) {
  const [open, setOpen] = useState(false);

  return (
    <FilterDrawer
      open={open}
      onOpenChange={setOpen}
      triggerLabel="فیلتر لاگ"
      title="فیلتر لاگ ممیزی"
    >
      <form action="/admin/audit-logs" method="get" className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">ماژول</span>
          <Select
            name="module"
            items={AUDIT_MODULES}
            defaultValue={module}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            عملیات
          </span>
          <Input
            name="action"
            defaultValue={action}
            placeholder="مثلاً personnel.view"
            dir="ltr"
            size="lg"
            clearable={false}
          />
        </label>

        <JalaliDateInput
          id="audit-from"
          name="from"
          label="از تاریخ"
          value={from}
        />
        <JalaliDateInput id="audit-to" name="to" label="تا تاریخ" value={to} />

        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" variant="filled" size="lg" className="flex-1">
            اعمال فیلتر
          </Button>
          <Link
            href="/admin/audit-logs"
            className="inline-flex min-h-10 items-center rounded-xl px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
          >
            پاک کردن
          </Link>
        </div>
      </form>
    </FilterDrawer>
  );
}
