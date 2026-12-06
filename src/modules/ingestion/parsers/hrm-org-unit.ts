import { normalizeDigits, normalizePersianText } from "@/core/normalization";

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

const SORTED_HRM_LABELS = [...HRM_LABELS].sort(
  (a, b) => b[0].length - a[0].length
);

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
    .replace(/^[:：\s]+/, "")
    .replace(/\bnull\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function assignParsedField(
  result: ParsedHrmOrgUnit,
  field: keyof ParsedHrmOrgUnit,
  rawValue: string
): void {
  const value = cleanHrmValue(rawValue);
  if (!value) return;

  if (field === "unitType") {
    result.unitType = value.includes("اداری") ? "admin_unit" : "school";
    return;
  }

  if (field === "activityStatus") {
    result.activityStatus = value;
    result.isActive = value === "فعال";
    return;
  }

  if (field === "postalCode") {
    const digits = normalizeDigits(value).replace(/\D/g, "");
    if (digits) result.postalCode = digits;
    return;
  }

  if (NUMERIC_FIELDS.has(field)) {
    const parsed = Number.parseInt(normalizeDigits(value), 10);
    if (!Number.isNaN(parsed)) {
      (result as Record<string, unknown>)[field] = parsed;
    }
    return;
  }

  (result as Record<string, unknown>)[field] = value;
}

function matchLineLabel(
  line: string
): { field: keyof ParsedHrmOrgUnit; inlineValue: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  for (const [label, field] of SORTED_HRM_LABELS) {
    if (trimmed === label) {
      return { field, inlineValue: "" };
    }
    if (trimmed.startsWith(label)) {
      const rest = trimmed.slice(label.length).trimStart();
      if (rest.startsWith(":") || rest.startsWith("：")) {
        return { field, inlineValue: rest.slice(1) };
      }
    }
  }
  return null;
}

function tryParseLineOriented(rawHeaderSlice: string): ParsedHrmOrgUnit | null {
  const lines = rawHeaderSlice.split(/\r?\n/).map((l) => normalizePersianText(l));
  let matchedLabelCount = 0;
  for (const line of lines) {
    if (matchLineLabel(line)) matchedLabelCount += 1;
  }

  // Only switch to line-oriented mode when multiple lines carry standalone/colon labels.
  if (matchedLabelCount < 3) {
    return null;
  }

  const result: ParsedHrmOrgUnit = {};
  const seenFields = new Set<keyof ParsedHrmOrgUnit>();
  let activeField: keyof ParsedHrmOrgUnit | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (activeField && buffer.length > 0) {
      assignParsedField(result, activeField, buffer.join(" "));
    }
    activeField = null;
    buffer = [];
  };

  for (const rawLine of lines) {
    const lineMatch = matchLineLabel(rawLine);
    if (lineMatch && !seenFields.has(lineMatch.field)) {
      flush();
      seenFields.add(lineMatch.field);
      activeField = lineMatch.field;
      if (lineMatch.inlineValue.trim()) {
        buffer.push(lineMatch.inlineValue);
      }
      continue;
    }
    if (activeField) {
      const trimmed = rawLine.trim();
      if (trimmed) buffer.push(trimmed);
    }
  }
  flush();

  return result;
}

function isStrongLabelBoundary(text: string, pos: number, labelLen: number): boolean {
  const before = pos > 0 ? text[pos - 1] : "\n";
  const after = pos + labelLen < text.length ? text[pos + labelLen] : "";
  const atLineStart = pos === 0 || before === "\n";
  const followedByColon = after === ":" || after === "：";
  const precededBySpace = before === " " || before === "\t";
  return atLineStart || followedByColon || !precededBySpace;
}

function hasStrongerLaterOccurrence(
  text: string,
  label: string,
  fromIndex: number
): boolean {
  let idx = text.indexOf(label, fromIndex);
  while (idx >= 0) {
    if (isStrongLabelBoundary(text, idx, label.length)) {
      return true;
    }
    idx = text.indexOf(label, idx + 1);
  }
  return false;
}

/** Parse copy-pasted text from the Ministry HRM system into structured org_unit fields. */
export function parseHrmOrgUnitText(rawText: string): ParsedHrmOrgUnit {
  const tableBoundary = rawText.search(/(?:^|\n)\s*ردیف\s*(?:\n|\[|$)/);
  const headerSlice =
    tableBoundary >= 0 ? rawText.slice(0, tableBoundary) : rawText;

  const lineResult = tryParseLineOriented(headerSlice);
  if (lineResult) {
    return lineResult;
  }

  const normalized = normalizePersianText(headerSlice);

  const matches: Array<{
    start: number;
    end: number;
    field: keyof ParsedHrmOrgUnit;
  }> = [];
  const seenFields = new Set<keyof ParsedHrmOrgUnit>();

  let cursor = 0;
  while (cursor < normalized.length) {
    let matched = false;
    for (const [label, field] of SORTED_HRM_LABELS) {
      if (!seenFields.has(field) && normalized.startsWith(label, cursor)) {
        // Avoid matching prose words inside names/addresses when the real label appears later.
        if (
          !isStrongLabelBoundary(normalized, cursor, label.length) &&
          hasStrongerLaterOccurrence(normalized, label, cursor + 1)
        ) {
          continue;
        }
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
    assignParsedField(result, current.field, normalized.slice(current.end, nextStart));
  }

  return result;
}
