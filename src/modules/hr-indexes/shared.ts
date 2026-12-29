/** Pure client-safe types, labels, and summary helper for HR indexes (no DB/Node imports). */

export const HR_INDEX_UNITS = ["person", "hour"] as const;
export type HrIndexUnit = (typeof HR_INDEX_UNITS)[number];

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
  notes: string | null;
  updatedAt: Date;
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
