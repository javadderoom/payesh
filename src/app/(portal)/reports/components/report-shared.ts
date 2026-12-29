import type { ReportDatasetMeta } from "@/modules/reporting/datasets";
import type {
  ReportAggregate,
  ReportHavingOperator,
  ReportOperator,
} from "@/modules/reporting/query-engine";

export const numberFa = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

export interface SavedReportSummary {
  id: string;
  title: string;
  description: string | null;
  datasetKey: string;
  querySpec: Record<string, unknown>;
  isShared: boolean;
  isOwner: boolean;
}

export interface ReportsWorkspaceProps {
  datasets: ReportDatasetMeta[];
  savedReports: SavedReportSummary[];
  canExport: boolean;
}

export interface FilterRow {
  id: number;
  field: string;
  operator: ReportOperator;
  value: string;
}

export type SavedColumnSpec =
  | string
  | { field: string; aggregate?: ReportAggregate; alias?: string };

export interface SavedHavingSpec {
  field: string;
  operator: ReportHavingOperator;
  value: unknown;
  aggregate?: ReportAggregate;
}

export const HAVING_OPERATOR_KEYS: readonly string[] = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
];

export interface SavedQueryExtras {
  columns: SavedColumnSpec[] | null;
  groupBy: string[];
  having: SavedHavingSpec[];
}

export function splitInValues(raw: string): string[] {
  return raw
    .split(/[,،\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export const OPERATOR_ITEMS: Array<{ value: ReportOperator; label: string }> = [
  { value: "contains", label: "شامل" },
  { value: "eq", label: "برابر با" },
  { value: "neq", label: "مخالف با" },
  { value: "in", label: "در فهرست (با ویرگول جدا کنید)" },
  { value: "gt", label: "بزرگ‌تر از" },
  { value: "gte", label: "بزرگ‌تر یا مساوی" },
  { value: "lt", label: "کوچک‌تر از" },
  { value: "lte", label: "کوچک‌تر یا مساوی" },
  { value: "is_null", label: "خالی است" },
  { value: "is_not_null", label: "خالی نیست" },
];

export const SORT_DIRECTION_ITEMS = [
  { value: "asc", label: "صعودی" },
  { value: "desc", label: "نزولی" },
];

export function formatCellValue(value: unknown, type: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "boolean") return value ? "بله" : "خیر";
  if (type === "number" && Number.isFinite(Number(value))) {
    return numberFa.format(Number(value));
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join("، ") : "—";
  }
  return String(value);
}
