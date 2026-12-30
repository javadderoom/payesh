"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { FilterDrawer } from "@/components/ui/filter-drawer";
import { Select } from "@/components/ui/select";
import { buildSelectOptionsWithCurrent } from "@/modules/catalogs/categories";

export interface PersonnelFilterValues {
  search?: string;
  staffCategory?: string;
  disciplineId?: string;
}

/** Search, staff category and discipline filters powered by DB-backed catalogs. */
export function PersonnelFilters({
  search = "",
  staffCategory = "",
  disciplineId = "",
  disciplines,
  staffCategories = [],
}: PersonnelFilterValues & {
  disciplines: readonly { id: string; name: string }[];
  staffCategories?: readonly { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);

  const staffCategoryItems = buildSelectOptionsWithCurrent(
    staffCategories,
    staffCategory,
    "همه کادرها"
  );

  const disciplineItems = [
    { value: "", label: "همه رشته‌ها" },
    ...disciplines.map((discipline) => ({
      value: discipline.id,
      label: discipline.name,
    })),
  ];

  const activeCount = [search, staffCategory, disciplineId].filter(Boolean).length;

  return (
    <FilterDrawer
      open={open}
      onOpenChange={setOpen}
      triggerLabel="فیلتر پرسنل"
      title="فیلتر فهرست پرسنل"
      activeCount={activeCount}
    >
      <form
        key={`${search}|${staffCategory}|${disciplineId}`}
        action="/personnel"
        method="get"
        className="flex flex-col gap-3"
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">جستجو</span>
          <Input
            name="search"
            defaultValue={search}
            placeholder="نام، کد ملی یا شماره پرسنلی"
            size="lg"
            clearable={false}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            نوع کادر
          </span>
          <Select
            name="staffCategory"
            items={staffCategoryItems}
            defaultValue={staffCategory}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            رشته تدریس
          </span>
          <Select
            name="disciplineId"
            items={disciplineItems}
            defaultValue={disciplineId}
            size="lg"
          />
        </label>

        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" variant="filled" size="lg" className="flex-1">
            اعمال فیلتر
          </Button>
          <Link
            href="/personnel"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-10 items-center rounded-xl px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
          >
            پاک کردن
          </Link>
        </div>
      </form>
    </FilterDrawer>
  );
}
