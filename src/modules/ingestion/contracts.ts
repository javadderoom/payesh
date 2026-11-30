import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import type { SourceMeta } from "@/core/db/schema/org-units";

export type IngestionSourceType = SourceMeta["sourceType"];

export interface IngestionBatchResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}

export interface IngestionAdapter<TInput, TNormalized> {
  readonly sourceType: IngestionSourceType;
  parse(input: TInput): Promise<TNormalized[]>;
}

/** Record manually edited field names in source_meta without losing prior overrides. */
export function markManualOverrides(
  existing: SourceMeta | null | undefined,
  fields: string[]
): SourceMeta {
  const overrideSet = new Set(existing?.manualOverrides ?? []);
  for (const field of fields) {
    overrideSet.add(field);
  }
  return {
    sourceType: "manual",
    manualOverrides: Array.from(overrideSet),
    ...(existing?.lastRunId ? { lastRunId: existing.lastRunId } : {}),
  };
}

export interface ParsedHrmOrgUnit {
  province?: string;
  district?: string;
  unitCode?: string;
  name?: string;
  unitType?: "school" | "admin_unit";
  educationLevel?: string;
  genderType?: string;
  shiftType?: string;
  locationType?: string;
  annexStatus?: string;
  governanceType?: string;
  schoolGrade?: number;
  complexType?: string;
  activityStatus?: string;
  isActive?: boolean;
  postalCode?: string;
  phone?: string;
  address?: string;
  studentCountTotal?: number;
  studentCount?: number;
  dormStudentCount?: number;
  inclusiveStudentCount?: number;
  labCount?: number;
  workshopCount?: number;
  siteComputerCount?: number;
  kitchenCount?: number;
  diningHallCount?: number;
  janitorRoomCount?: number;
}

const HRM_LABELS: ReadonlyArray<readonly [string, keyof ParsedHrmOrgUnit]> = [
  ["تعداد دانش آموز این واحد و ضمیمه ها", "studentCountTotal"],
  ["تعداد دانش آموز این واحد", "studentCount"],
  ["تعداد دانش آموزان خوابگاهی", "dormStudentCount"],
  ["تعداد دانش آموزان تلفیقی", "inclusiveStudentCount"],
  ["تعداد کامپیوتر سایت", "siteComputerCount"],
  ["تعداد سلف سرویس", "diningHallCount"],
  ["تعداد اتاق سرایداری", "janitorRoomCount"],
  ["تعداد آزمایشگاه", "labCount"],
  ["تعداد آشپزخانه", "kitchenCount"],
  ["تعداد کارگاه", "workshopCount"],
  ["نوع واحد سازمانی", "unitType"],
  ["محل استقرار", "locationType"],
  ["حالت فعالیت", "activityStatus"],
  ["درجه مدرسه", "schoolGrade"],
  ["نوع اداره", "governanceType"],
  ["نوع مجتمع", "complexType"],
  ["نام واحد", "name"],
  ["کد واحد", "unitCode"],
  ["کد پستی", "postalCode"],
  ["شماره تلفن", "phone"],
  ["جنسیت", "genderType"],
  ["وضعیت", "annexStatus"],
  ["منطقه", "district"],
  ["استان", "province"],
  ["نشانی", "address"],
  ["آدرس", "address"],
  ["نوبت", "shiftType"],
  ["تلفن", "phone"],
  ["دوره", "educationLevel"],
];

const NUMERIC_FIELDS = new Set<keyof ParsedHrmOrgUnit>([
  "schoolGrade",
  "studentCountTotal",
  "studentCount",
  "dormStudentCount",
  "inclusiveStudentCount",
  "labCount",
  "workshopCount",
  "siteComputerCount",
  "kitchenCount",
  "diningHallCount",
  "janitorRoomCount",
]);

function cleanHrmValue(raw: string): string {
  return raw
    .replace(/\bnull\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse copy-pasted text from the Ministry HRM system into structured org_unit fields. */
export function parseHrmOrgUnitText(rawText: string): ParsedHrmOrgUnit {
  const tableBoundary = rawText.search(/(?:^|\n)\s*ردیف\s*(?:\n|\[|$)/);
  const headerSlice =
    tableBoundary >= 0 ? rawText.slice(0, tableBoundary) : rawText;
  const normalized = normalizePersianText(headerSlice);
  const sortedLabels = [...HRM_LABELS].sort(
    (a, b) => b[0].length - a[0].length
  );

  const matches: Array<{
    start: number;
    end: number;
    field: keyof ParsedHrmOrgUnit;
  }> = [];
  const seenFields = new Set<keyof ParsedHrmOrgUnit>();

  let cursor = 0;
  while (cursor < normalized.length) {
    let matched = false;
    for (const [label, field] of sortedLabels) {
      if (!seenFields.has(field) && normalized.startsWith(label, cursor)) {
        matches.push({ start: cursor, end: cursor + label.length, field });
        seenFields.add(field);
        cursor += label.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      cursor += 1;
    }
  }

  const result: ParsedHrmOrgUnit = {};

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const nextStart =
      i + 1 < matches.length ? matches[i + 1].start : normalized.length;
    const value = cleanHrmValue(normalized.slice(current.end, nextStart));
    if (!value) continue;

    if (current.field === "unitType") {
      result.unitType = value.includes("اداری") ? "admin_unit" : "school";
      continue;
    }

    if (current.field === "activityStatus") {
      result.activityStatus = value;
      result.isActive = value === "فعال";
      continue;
    }

    if (current.field === "postalCode") {
      const digits = normalizeDigits(value).replace(/\D/g, "");
      if (digits) result.postalCode = digits;
      continue;
    }

    if (NUMERIC_FIELDS.has(current.field)) {
      const parsed = Number.parseInt(normalizeDigits(value), 10);
      if (!Number.isNaN(parsed)) {
        (result as Record<string, unknown>)[current.field] = parsed;
      }
      continue;
    }

    (result as Record<string, unknown>)[current.field] = value;
  }

  return result;
}
