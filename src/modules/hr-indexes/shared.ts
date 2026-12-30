/** Pure client-safe types, labels, and summary helper for HR indexes (no DB/Node imports). */

export const HR_INDEX_UNITS = ["person", "hour"] as const;
export type HrIndexUnit = (typeof HR_INDEX_UNITS)[number];

export const HR_INDEX_QUOTA_SCOPES = [
  "all",
  "non_public",
  "non_obligated",
] as const;
export type HrIndexQuotaScope = (typeof HR_INDEX_QUOTA_SCOPES)[number];

export const HR_INDEX_QUOTA_SCOPE_LABELS: Record<HrIndexQuotaScope, string> = {
  all: "همه واحدها و ساعات",
  non_public: "فقط مدارس غیردولتی",
  non_obligated: "فقط ساعات غیرموظف",
};

export type HrIndexStatus = "zero" | "available" | "full" | "exceeded";

export const HR_INDEX_UNIT_LABELS: Record<HrIndexUnit, string> = {
  person: "نفر",
  hour: "ساعت",
};

export const HR_INDEX_STATUS_LABELS: Record<HrIndexStatus, string> = {
  zero: "صفر",
  available: "دارای مانده",
  full: "تکمیل",
  exceeded: "مازاد بر شاخص",
};

export interface HrIndexRow {
  id: string;
  academicYearId: string;
  rowNumber: number | null;
  districtCode: string | null;
  districtName: string | null;
  title: string;
  unit: HrIndexUnit;
  allocatedValue: number;
  usedValue: number;
  remainingValue: number;
  changeRequestValue: number;
  utilizationPercent: number | null;
  status: HrIndexStatus;
  linkedPositionIds?: string[];
  linkedRoleTypes?: string[];
  effectiveRatio?: number;
  quotaScope?: HrIndexQuotaScope;
  notes: string | null;
  updatedAt: Date;
}

export interface EffectiveQuotaResult {
  ratio: number;
  effectiveAllocated: number;
  effectiveRemaining: number;
  effectiveStatus: HrIndexStatus;
}

/**
 * Compute effective authorization cap for an HR index row.
 * Per user decision, person-unit quotas use `floor(allocated * ratio / 100)`.
 * Hour-unit quotas keep up to 2 decimal places.
 */
export function computeEffectiveQuota(
  row: Pick<HrIndexRow, "unit" | "allocatedValue" | "usedValue" | "effectiveRatio">,
  overrideRatio?: number | null
): EffectiveQuotaResult {
  const ratio =
    typeof overrideRatio === "number" && Number.isFinite(overrideRatio)
      ? Math.min(100, Math.max(0, overrideRatio))
      : typeof row.effectiveRatio === "number" && Number.isFinite(row.effectiveRatio)
        ? Math.min(100, Math.max(0, row.effectiveRatio))
        : 80;

  if (row.allocatedValue <= 0 && row.usedValue <= 0) {
    return {
      ratio,
      effectiveAllocated: 0,
      effectiveRemaining: 0,
      effectiveStatus: "zero",
    };
  }

  const rawCap = (row.allocatedValue * ratio) / 100;
  const effectiveAllocated =
    row.unit === "person" ? Math.floor(rawCap + 1e-9) : round2(rawCap);
  const effectiveRemaining = round2(effectiveAllocated - row.usedValue);
  const effectiveStatus: HrIndexStatus =
    row.usedValue > effectiveAllocated
      ? "exceeded"
      : row.usedValue === effectiveAllocated
        ? "full"
        : "available";

  return {
    ratio,
    effectiveAllocated,
    effectiveRemaining,
    effectiveStatus,
  };
}

export interface HrIndexUnitTotals {
  rowCount: number;
  nonZeroRowCount: number;
  allocated: number;
  used: number;
  remaining: number;
  changeRequest: number;
}

export interface HrIndexSummary {
  totalRows: number;
  nonZeroRows: number;
  zeroRows: number;
  availableRows: number;
  fullRows: number;
  exceededRows: number;
  changeRequestRows: number;
  person: HrIndexUnitTotals;
  hour: HrIndexUnitTotals;
}

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function emptyUnitTotals(): HrIndexUnitTotals {
  return {
    rowCount: 0,
    nonZeroRowCount: 0,
    allocated: 0,
    used: 0,
    remaining: 0,
    changeRequest: 0,
  };
}

/** Pure helper computing row metrics and per-unit summary (never mixes نفر and ساعت totals). */
export function summarizeHrIndexes(rows: readonly HrIndexRow[]): HrIndexSummary {
  const person = emptyUnitTotals();
  const hour = emptyUnitTotals();
  let nonZeroRows = 0;
  let zeroRows = 0;
  let availableRows = 0;
  let fullRows = 0;
  let exceededRows = 0;
  let changeRequestRows = 0;

  for (const row of rows) {
    const bucket = row.unit === "hour" ? hour : person;
    bucket.rowCount += 1;
    bucket.allocated = round2(bucket.allocated + row.allocatedValue);
    bucket.used = round2(bucket.used + row.usedValue);
    bucket.remaining = round2(bucket.remaining + row.remainingValue);
    bucket.changeRequest = round2(bucket.changeRequest + row.changeRequestValue);

    if (row.allocatedValue > 0 || row.usedValue > 0 || row.changeRequestValue > 0) {
      nonZeroRows += 1;
      bucket.nonZeroRowCount += 1;
    } else {
      zeroRows += 1;
    }
    if (row.changeRequestValue > 0) changeRequestRows += 1;

    if (row.status === "available") availableRows += 1;
    else if (row.status === "full") fullRows += 1;
    else if (row.status === "exceeded") exceededRows += 1;
  }

  return {
    totalRows: rows.length,
    nonZeroRows,
    zeroRows,
    availableRows,
    fullRows,
    exceededRows,
    changeRequestRows,
    person,
    hour,
  };
}
