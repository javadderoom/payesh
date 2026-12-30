"use client";

import {
  HR_INDEX_QUOTA_SCOPE_LABELS,
  HR_INDEX_QUOTA_SCOPES,
  HR_INDEX_STATUS_LABELS,
  type HrIndexRow,
  type HrIndexStatus,
  type HrIndexSummary,
} from "@/modules/hr-indexes/shared";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

export function formatValue(val: number): string {
  return numberFa.format(val);
}

export function signedValue(val: number): string {
  if (val > 0) return `+${numberFa.format(val)}`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))}`;
  return "۰";
}

export function HrIndexStatusBadge({ status }: { status: HrIndexStatus }) {
  const styles: Record<HrIndexStatus, string> = {
    available: "bg-sky-50 text-sky-800 ring-sky-200/80",
    full: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    exceeded: "bg-rose-50 text-rose-700 ring-rose-200/80",
    zero: "bg-slate-100 text-slate-500 ring-slate-200/80",
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${styles[status]}`}
    >
      {HR_INDEX_STATUS_LABELS[status]}
    </span>
  );
}

export const UNIT_FILTER_ITEMS = [
  { value: "all", label: "همه واحدها (نفر و ساعت)" },
  { value: "person", label: "فقط نفری (نفر)" },
  { value: "hour", label: "فقط ساعتی (ساعت)" },
];

export const STATUS_FILTER_ITEMS = [
  { value: "all", label: "همه ردیف‌ها (شامل صفر)" },
  { value: "nonzero", label: "فقط غیرصفر" },
  { value: "available", label: "دارای مانده" },
  { value: "full", label: "تکمیل" },
  { value: "exceeded", label: "مازاد بر شاخص" },
  { value: "zero", label: "فقط صفر" },
];

export const UNIT_SELECT_ITEMS = [
  { value: "person", label: "نفر" },
  { value: "hour", label: "ساعت" },
];

export const QUOTA_SCOPE_SELECT_ITEMS = HR_INDEX_QUOTA_SCOPES.map((scope) => ({
  value: scope,
  label: HR_INDEX_QUOTA_SCOPE_LABELS[scope],
}));

export interface HrIndexesViewProps {
  academicYear: { id: string; code: string; title: string } | null;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  rows: readonly HrIndexRow[];
  summary: HrIndexSummary;
  positions?: readonly { id: string; title: string }[];
  canEdit: boolean;
  canExport: boolean;
}
