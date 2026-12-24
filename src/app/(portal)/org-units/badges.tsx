/** Shared unit badges, so list and detail pages speak the same visual language. */

import { DEFAULT_UNIT_TYPE_LABELS } from "@/modules/catalogs/categories";

export function unitTypeLabel(
  type: string | null | undefined,
  labels?: Record<string, string>
): string {
  if (!type) return "نامشخص";
  return labels?.[type] ?? DEFAULT_UNIT_TYPE_LABELS[type] ?? "نامشخص";
}

export function UnitTypeBadge({
  type,
  labels,
}: {
  type: string | null | undefined;
  labels?: Record<string, string>;
}) {
  const school = type === "school";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        school
          ? "bg-sky-50 text-sky-700 ring-sky-200/70"
          : "bg-indigo-50 text-indigo-700 ring-indigo-200/70"
      }`}
    >
      {unitTypeLabel(type, labels)}
    </span>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
          : "bg-slate-100 text-slate-500 ring-slate-200"
      }`}
    >
      {active ? "فعال" : "غیرفعال"}
    </span>
  );
}
