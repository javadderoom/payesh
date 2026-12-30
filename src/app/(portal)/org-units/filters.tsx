"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { FilterDrawer } from "@/components/ui/filter-drawer";
import { Select } from "@/components/ui/select";
import { buildSelectOptionsWithCurrent } from "@/modules/catalogs/categories";

const STATUS_ITEMS = [
  { value: "active", label: "فعال" },
  { value: "inactive", label: "غیرفعال" },
  { value: "all", label: "همه" },
  { value: "archived", label: "بایگانی‌شده" },
];

const POOL_MODE_ITEMS = [
  { value: "all", label: "همه واحدها" },
  { value: "manual_pool", label: "استخر نیرو (دستی)" },
  { value: "manual_non_pool", label: "غیراستخر (دستی)" },
  { value: "auto", label: "تشخیص خودکار" },
];

export interface OrgUnitFilterOptions {
  unitTypes?: readonly { value: string; label: string }[];
  governanceTypes?: readonly { value: string; label: string }[];
  educationLevels?: readonly { value: string; label: string }[];
  annexStatuses?: readonly { value: string; label: string }[];
}

/** Search and org-unit filters powered by DB-backed catalogs. */
export function OrgUnitFilters({
  search = "",
  unitType = "",
  status = "active",
  educationLevel = "",
  governanceType = "",
  annexStatus = "",
  poolMode = "all",
  educationLevels = [],
  options,
}: {
  search?: string;
  unitType?: string;
  status?: "active" | "inactive" | "all" | "archived";
  educationLevel?: string;
  governanceType?: string;
  annexStatus?: string;
  poolMode?: "all" | "manual_pool" | "manual_non_pool" | "auto";
  educationLevels?: readonly string[];
  options?: OrgUnitFilterOptions;
}) {
  const [open, setOpen] = useState(false);

  const unitTypeItems = buildSelectOptionsWithCurrent(
    options?.unitTypes ?? [],
    unitType,
    "همه واحدها"
  );
  const governanceItems = buildSelectOptionsWithCurrent(
    options?.governanceTypes ?? [],
    governanceType,
    "همه"
  );
  const annexStatusItems = buildSelectOptionsWithCurrent(
    options?.annexStatuses ?? [],
    annexStatus,
    "همه وضعیت‌ها"
  );

  const catalogLevels = options?.educationLevels ?? [];
  const mergedLevels = [
    ...catalogLevels,
    ...educationLevels
      .filter((lvl) => !catalogLevels.some((item) => item.value === lvl))
      .map((lvl) => ({ value: lvl, label: lvl })),
  ];
  const educationLevelItems = buildSelectOptionsWithCurrent(
    mergedLevels,
    educationLevel,
    "همه دوره‌ها"
  );

  const activeCount = [
    search,
    unitType,
    educationLevel,
    governanceType,
    annexStatus,
    poolMode !== "all" ? poolMode : "",
    status !== "active" ? status : "",
  ].filter(Boolean).length;

  return (
    <FilterDrawer
      open={open}
      onOpenChange={setOpen}
      triggerLabel="فیلتر واحدها"
      title="فیلتر واحدهای سازمانی"
      activeCount={activeCount}
    >
      <form
        key={`${search}|${unitType}|${status}|${educationLevel}|${governanceType}|${annexStatus}|${poolMode}`}
        action="/org-units"
        method="get"
        className="flex flex-col gap-3"
      >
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
            items={unitTypeItems}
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
            items={educationLevelItems}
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
            items={governanceItems}
            defaultValue={governanceType}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            وضعیت ضمیمه
          </span>
          <Select
            name="annexStatus"
            items={annexStatusItems}
            defaultValue={annexStatus}
            size="lg"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            نقش استخر نیرو
          </span>
          <Select
            name="poolMode"
            items={POOL_MODE_ITEMS}
            defaultValue={poolMode}
            size="lg"
          />
        </label>

        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" variant="filled" size="lg" className="flex-1">
            اعمال فیلتر
          </Button>
          <Link
            href="/org-units"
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
