import type { HrIndexRow } from "@/modules/hr-indexes/shared";
import type { StaffingWorkbenchData } from "@/modules/staffing/service";

export const numberFa = new Intl.NumberFormat("fa-IR");

export function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

export type StaffingSection = "slots" | "candidates" | "drafts";
export type CoverageFilter =
  | "all"
  | "official_short"
  | "simulated_short"
  | "draft_covered";
export type SlotPoolFilter = "all" | "non_pool" | "manual_pool" | "auto_pool";
export type StaffPoolFilter =
  | "all"
  | "any_pool"
  | "manual_pool"
  | "auto_pool"
  | "non_pool";
export type StaffDisciplineFilter = "any" | "direct" | "qualified" | "historical";
export type StaffCapacityFilter = "available" | "all" | "has_draft";

export interface StaffingInitialFilters {
  slotSearch?: string;
  slotUnitType?: "school" | "all" | "admin_unit";
  slotEducationLevel?: string;
  slotGender?: string;
  slotRole?: string;
  slotDisciplineId?: string;
  onlyUnmatched?: boolean;
  candSearch?: string;
  candPoolFilter?: StaffPoolFilter;
  candCapacity?: StaffCapacityFilter;
  includeInactiveCand?: boolean;
}

export interface StaffingWorkbenchProps {
  section: StaffingSection;
  initialFilters?: StaffingInitialFilters;
  data: StaffingWorkbenchData;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  educationLevels: readonly { value: string; label: string }[];
  genderTypes: readonly { value: string; label: string }[];
  disciplines: readonly { id: string; name: string }[];
  reductionReasons: readonly { value: string; label: string }[];
  hrIndexRows?: readonly HrIndexRow[];
  canEdit: boolean;
  canExport: boolean;
}

export const COVERAGE_ITEMS = [
  { value: "all", label: "همه وضعیت‌ها" },
  { value: "official_short", label: "دارای کسری رسمی" },
  { value: "simulated_short", label: "کسری پس از پیش‌نویس" },
  { value: "draft_covered", label: "تکمیل‌شده با پیش‌نویس" },
];

export const SLOT_POOL_ITEMS = [
  { value: "all", label: "همه واحدها" },
  { value: "non_pool", label: "بدون استخر نیرو" },
  { value: "manual_pool", label: "فقط استخر دستی" },
  { value: "auto_pool", label: "فقط استخر خودکار" },
];

export const STAFF_POOL_ITEMS = [
  { value: "all", label: "همه نیروها" },
  { value: "any_pool", label: "همه استخرها" },
  { value: "manual_pool", label: "استخر دستی" },
  { value: "auto_pool", label: "استخر خودکار" },
  { value: "non_pool", label: "غیراستخر (مدارس/عادی)" },
];

export const STAFF_DISC_SCOPE_ITEMS = [
  { value: "any", label: "فعلی / صلاحیت / سابقه" },
  { value: "direct", label: "فقط رشته فعلی یا اصلی" },
  { value: "qualified", label: "فقط صلاحیت ثبت‌شده" },
  { value: "historical", label: "فقط سابقه تدریس قبلی" },
];

export const STAFF_CAPACITY_ITEMS = [
  { value: "available", label: "دارای ساعت آزاد" },
  { value: "all", label: "شامل تکمیل‌شده‌ها (اضافه‌تدریس)" },
  { value: "has_draft", label: "دارای پیش‌نویس" },
];

export const UNIT_TYPE_FILTER_ITEMS = [
  { value: "school", label: "فقط مدارس" },
  { value: "all", label: "مدارس + واحدهای اداری" },
  { value: "admin_unit", label: "فقط واحدهای اداری" },
];

export function sectionPath(target: StaffingSection): string {
  if (target === "candidates") return "/staffing/candidates";
  if (target === "drafts") return "/staffing/drafts";
  return "/staffing";
}
