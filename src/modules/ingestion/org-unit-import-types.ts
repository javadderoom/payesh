import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import type { RawHrmFullPayload } from "./hrm-catalogs";

export type HrmImportFormat = "org_units_raw" | "units_full";
export type OrgUnitImportScope = "all" | "active_only";

export interface OrgUnitImportInput {
  filename?: string;
  /** Parsed JSON object from org-units-raw.json or all-units-full.json. */
  payload: unknown;
  /** Required when importing a units_full payload (needs / assignments). */
  academicYearId?: string;
  /** Default "all" (imports active and inactive units). */
  scope?: OrgUnitImportScope;
  /** Default true (skips revised 0-hour need rows from HRM). */
  skipZeroHours?: boolean;
  /** Default true (imports matched signifDetails rows as assignments). */
  includeAssignments?: boolean;
}

export interface UnmatchedAssignmentSample {
  unitCode: string;
  fullName: string;
  personnelCode: string;
  reason: "missing_personnel_code" | "personnel_not_found";
}

export interface OrgUnitImportPreview {
  format: HrmImportFormat;
  totalUnits: number;
  newUnitsCount: number;
  existingUnitsCount: number;
  totalNeedRows: number;
  acceptedNeedRows: number;
  skippedZeroNeedRows: number;
  newNeedRows: number;
  existingNeedRows: number;
  totalSignifRows: number;
  matchedSignifRows: number;
  unmatchedSignifRows: number;
  missingPersonnelCodeSignifRows: number;
  unmatchedPersonnelSample: UnmatchedAssignmentSample[];
  warnings: Array<{ message: string; count: number }>;
}

export interface OrgUnitImportOutcome {
  runId: string;
  format: HrmImportFormat;
  unitsInserted: number;
  unitsUpdated: number;
  unitsSkipped: number;
  needsInserted: number;
  needsUpdated: number;
  needsSkipped: number;
  needsZeroSkipped: number;
  assignmentsInserted: number;
  assignmentsUpdated: number;
  assignmentsSkipped: number;
  assignmentsUnmatched: number;
  assignmentsMissingPersonnelCode: number;
  warnings: Array<{ message: string; count: number }>;
}

export interface ParsedUnitInput {
  externalKey: string | null;
  dependencyParentKey: string | null;
  unitCode: string;
  parentUnitCode: string | null;
  name: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  province: string | null;
  district: string | null;
  educationLevel: string | null;
  modality: string | null;
  subModality: string | null;
  genderType: string | null;
  shiftType: string | null;
  subShiftType: string | null;
  locationType: string | null;
  annexStatus: string | null;
  governanceType: string | null;
  schoolGrade: number | null;
  complexType: string | null;
  activityStatus: string | null;
  isActive: boolean;
  studentCountTotal: number | null;
  studentCount: number | null;
  dormStudentCount: number | null;
  inclusiveStudentCount: number | null;
  labCount: number | null;
  workshopCount: number | null;
  siteComputerCount: number | null;
  kitchenCount: number | null;
  diningHallCount: number | null;
  janitorRoomCount: number | null;
  classroomCount: number | null;
  computerRoomCount: number | null;
  isShahed: boolean | null;
  isQuranic: boolean | null;
}

export interface ParsedNeedInput {
  externalKey: string;
  unitCode: string;
  unitExternalKey: string | null;
  positionTitle: string;
  disciplineName: string | null;
  requiredHours: number;
  notes: string | null;
}

export interface ParsedSignifInput {
  externalKey: string;
  unitCode: string;
  unitExternalKey: string | null;
  personnelCode: string;
  fullName: string;
  positionTitle: string;
  disciplineName: string | null;
  hourTypeCode: number;
  hourTypeLabel: string;
  hourBucket: "obligated" | "non_obligated";
  hourTypeKnown: boolean;
  hours: number;
  startDate: Date | null;
  endDate: Date | null;
  decreeNumber: string | null;
  extraData: Record<string, unknown>;
}

export interface AnalyzedPayload {
  format: HrmImportFormat;
  units: ParsedUnitInput[];
  needs: ParsedNeedInput[];
  zeroNeedCount: number;
  signifs: ParsedSignifInput[];
  rawFullPayload: RawHrmFullPayload | null;
  warnings: Array<{ message: string; count: number }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

export function cleanText(value: unknown, maxLen?: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = normalizePersianText(value);
  if (!normalized || normalized === "_") return null;
  return maxLen ? normalized.slice(0, maxLen) : normalized;
}

export function cleanCode(value: unknown, maxLen = 32): string {
  if (value === null || value === undefined) return "";
  return normalizeDigits(String(value)).trim().slice(0, maxLen);
}

export function cleanUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function cleanNonZeroUuid(value: unknown): string | null {
  const parsed = cleanUuid(value);
  return parsed && parsed !== ZERO_UUID ? parsed : null;
}

export function cleanOptionalBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return null;
}

export function cleanNonNegativeInt(value: unknown, max = 100000): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(0, Math.trunc(n)));
}

export function cleanDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
