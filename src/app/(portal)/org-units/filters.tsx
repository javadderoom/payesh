"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { FilterDrawer } from "@/components/ui/filter-drawer";
import { Select } from "@/components/ui/select";

const UNIT_TYPE_ITEMS = [
  { value: "", label: "همه واحدها" },
  { value: "school", label: "مدرسه" },
  { value: "admin_unit", label: "واحد اداری" },
];

const STATUS_ITEMS = [
  { value: "active", label: "فعال" },
  { value: "inactive", label: "غیرفعال" },
  { value: "all", label: "همه" },
];

const GOVERNANCE_ITEMS = [
  { value: "", label: "همه" },
  { value: "دولتی", label: "دولتی" },
  { value: "غیردولتی", label: "غیردولتی" },
];

const EDUCATION_LEVEL_ITEMS = [
  { value: "", label: "همه دوره‌ها" },
  { value: "پیش دبستانی(کودکستانی)", label: "پیش‌دبستانی" },
  { value: "ابتدایی", label: "ابتدایی" },
  { value: "متوسطه دوره اول", label: "متوسطه دوره اول" },
  { value: "متوسطه دوره دوم نظری", label: "متوسطه دوره دوم نظری" },
  { value: "متوسطه دوره دوم فنی و حرفه ای", label: "فنی و حرفه‌ای" },
  { value: "متوسطه دوره دوم کاردانش", label: "کاردانش" },
  { value: "استثنایی", label: "استثنایی" },
];

/** Search and org-unit filters, as a static panel on desktop and a sheet on phones. */
export function OrgUnitFilters({
  search = "",
  unitType = "",
  status = "active",
  educationLevel = "",
  governanceType = "",
}: {
  search?: string;
  unitType?: string;
  status?: "active" | "inactive" | "all";
  educationLevel?: string;
  governanceType?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <FilterDrawer
      open={open}
      onOpenChange={setOpen}
      triggerLabel="فیلتر واحدها"
      title="فیلتر واحدهای سازمانی"
    >
      <form action="/org-units" method="get" className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">جستجو</span>
          <Input
            name="search"
            defaultValue={search}
            placeholder="نام یا کد واحد"
            size="lg"
            clearable={false}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">وضعیت</span>
          <Select
            name="status"
            items={STATUS_ITEMS}
            defaultValue={status}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">نوع واحد</span>
          <Select
            name="unitType"
            items={UNIT_TYPE_ITEMS}
            defaultValue={unitType}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            دوره تحصیلی
          </span>
          <Select
            name="educationLevel"
            items={EDUCATION_LEVEL_ITEMS}
            defaultValue={educationLevel}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            نوع اداره
          </span>
          <Select
            name="governanceType"
            items={GOVERNANCE_ITEMS}
            defaultValue={governanceType}
            size="lg"
          />
        </label>

        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" variant="filled" size="lg" className="flex-1">
            اعمال فیلتر
          </Button>
          <Link
            href="/org-units"
            className="inline-flex min-h-10 items-center rounded-xl px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
          >
            پاک کردن
          </Link>
        </div>
      </form>
    </FilterDrawer>
  );
}
