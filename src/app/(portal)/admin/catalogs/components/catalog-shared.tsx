"use client";

import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";

export const numberFa = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 1,
});

export interface CatalogAcademicYear {
  id: string;
  code: string;
  title: string;
  isCurrent: boolean;
}

export interface CatalogPosition {
  id: string;
  code: string;
  title: string;
  roleType: string;
  defaultObligatedHours: string;
  requiresDiscipline: boolean;
  isActive: boolean;
}

export interface CatalogDiscipline {
  id: string;
  code: string;
  name: string;
  aliases: string[];
  isActive: boolean;
}

export interface CatalogLookupItem {
  id: string;
  category: string;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
}

export type TabKey = "years" | "positions" | "disciplines" | "lookups";

export interface CatalogsWorkspaceProps {
  section: TabKey;
  years: CatalogAcademicYear[];
  positions: CatalogPosition[];
  disciplines: CatalogDiscipline[];
  items: CatalogLookupItem[];
}

export const ROLE_ITEMS = ROLE_TYPES.map((role) => ({
  value: role,
  label: ROLE_TYPE_LABELS[role] ?? role,
}));

export const STATUS_FILTER_ITEMS = [
  { value: "all", label: "همه وضعیت‌ها" },
  { value: "active", label: "فقط فعال" },
  { value: "inactive", label: "فقط غیرفعال" },
];

export function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
          : "bg-slate-100 text-slate-500 ring-slate-200"
      }`}
    >
      {active ? "فعال" : "غیرفعال"}
    </span>
  );
}
