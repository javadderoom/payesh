/** Shared unit badges, so list and detail pages speak the same visual language. */

export const ROLE_LABELS: Record<string, string> = {
  principal: "مدیر",
  vice_principal: "معاون",
  teacher: "دبیر / آموزگار",
  counselor: "مشاور",
  parvareshi_trainer: "مربی پرورشی",
  admin_staff: "کارمند اداری",
  other: "سایر",
};

export function unitTypeLabel(type: string | null | undefined): string {
  if (type === "school") return "مدرسه";
  if (type === "admin_unit") return "واحد اداری";
  return "نامشخص";
}

export function UnitTypeBadge({ type }: { type: string | null | undefined }) {
  const school = type === "school";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        school
          ? "bg-sky-50 text-sky-700 ring-sky-200/70"
          : "bg-indigo-50 text-indigo-700 ring-indigo-200/70"
      }`}
    >
      {unitTypeLabel(type)}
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
