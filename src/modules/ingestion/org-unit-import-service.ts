import { randomUUID } from "node:crypto";
import { and, eq, isNull, ne } from "drizzle-orm";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import {
  academicYears,
  assignments,
  ingestionRuns,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
} from "@/core/db/schema";
import {
  normalizeDigits,
  normalizePersianText,
} from "@/core/normalization";
import {
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  compactHrmCatalogKey,
  ensureHrmCatalogs,
  extractHrmCatalogsFromPayload,
  inferHrmPositionSpec,
  mapHrmHourType,
  normalizeHrmCatalogKey,
  resolveHrmDisciplineName,
  type RawHrmFullPayload,
} from "./hrm-catalogs";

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

type OrgUnitRow = typeof orgUnits.$inferSelect;
type NeedRow = typeof unitStaffingNeeds.$inferSelect;
type AssignmentRow = typeof assignments.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanText(value: unknown, maxLen?: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = normalizePersianText(value);
  if (!normalized || normalized === "_") return null;
  return maxLen ? normalized.slice(0, maxLen) : normalized;
}

function cleanCode(value: unknown, maxLen = 32): string {
  if (value === null || value === undefined) return "";
  return normalizeDigits(String(value)).trim().slice(0, maxLen);
}

function cleanUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function cleanNonNegativeInt(value: unknown, max = 100000): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(0, Math.trunc(n)));
}

function cleanDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

interface ParsedUnitInput {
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

interface ParsedNeedInput {
  externalKey: string;
  unitCode: string;
  unitExternalKey: string | null;
  positionTitle: string;
  disciplineName: string | null;
  requiredHours: number;
  notes: string | null;
}

interface ParsedSignifInput {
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

interface AnalyzedPayload {
  format: HrmImportFormat;
  units: ParsedUnitInput[];
  needs: ParsedNeedInput[];
  zeroNeedCount: number;
  signifs: ParsedSignifInput[];
  rawFullPayload: RawHrmFullPayload | null;
  warnings: Array<{ message: string; count: number }>;
}

export function detectHrmJsonFormat(payload: unknown): HrmImportFormat {
  if (!payload || typeof payload !== "object") {
    throw new ValidationError("فرمت فایل JSON نامعتبر است.");
  }
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.items)) return "org_units_raw";
  if (Array.isArray(obj.units)) return "units_full";
  throw new ValidationError(
    "ساختار فایل پشتیبانی نمی‌شود؛ فایل باید شامل آرایه items (خروجی واحدها) یا units (گزارش کامل) باشد."
  );
}

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

function cleanNonZeroUuid(value: unknown): string | null {
  const parsed = cleanUuid(value);
  return parsed && parsed !== ZERO_UUID ? parsed : null;
}

function cleanOptionalBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return null;
}

function parseRawOrgUnit(raw: Record<string, unknown>): ParsedUnitInput | null {
  const unitCode = cleanCode(raw.Code);
  const name = cleanText(raw.Desc, 200);
  if (!unitCode || !name) return null;

  const isSchool =
    String(raw.OrgTypeAlias ?? "").toLowerCase() === "school" ||
    normalizeHrmCatalogKey(typeof raw.OrgTypeDesc === "string" ? raw.OrgTypeDesc : "") ===
      "مدرسه";
  const isActive = raw.Active !== false;

  const incLight = cleanNonNegativeInt(raw.Old_KhafifTalfighiCount) ?? 0;
  const incSevere = cleanNonNegativeInt(raw.Old_ShadidTalfighiCount) ?? 0;

  return {
    externalKey: cleanUuid(raw.Key),
    dependencyParentKey: cleanNonZeroUuid(raw.DependencyParentKey),
    unitCode,
    parentUnitCode: cleanCode(raw.ParentCode) || null,
    name,
    unitType: isSchool ? "school" : "admin_unit",
    unitSubtype: cleanText(raw.OrgTypeDesc, 64),
    province: cleanText(raw.ProvinceDesc, 160),
    district: cleanText(raw.RegionDesc, 120),
    educationLevel: cleanText(raw.EducationalPeriodDesc, 64),
    modality: cleanText(raw.EduUnitModalityDesc, 64),
    subModality: cleanText(raw.EduUnitSubModalityDesc, 64),
    genderType: cleanText(raw.SchoolGenderValue, 32),
    shiftType: cleanText(raw.ShiftTypeValue, 32),
    subShiftType: cleanText(raw.SubShiftTypeValue, 64),
    locationType: cleanText(raw.Location, 32),
    annexStatus: cleanText(raw.DependencyTypeValue, 64),
    governanceType: cleanText(raw.RunTypeEduUnitDesc, 64),
    schoolGrade: cleanNonNegativeInt(raw.Grade, 10),
    complexType: cleanText(raw.ComplexTypeValue, 64),
    activityStatus: isActive ? "فعال" : "غیرفعال",
    isActive,
    studentCountTotal: cleanNonNegativeInt(raw.Old_StudentsCount),
    studentCount: cleanNonNegativeInt(raw.Old_NetStudentsCount),
    dormStudentCount: cleanNonNegativeInt(raw.Old_bedroomStudetns),
    inclusiveStudentCount: incLight + incSevere,
    labCount: cleanNonNegativeInt(raw.Old_Laboratory),
    workshopCount: cleanNonNegativeInt(raw.Old_CagesCount),
    siteComputerCount: cleanNonNegativeInt(raw.Old_ComputerSiteCount),
    kitchenCount: cleanNonNegativeInt(raw.Old_Kitchens),
    diningHallCount: cleanNonNegativeInt(raw.Old_Selfservicess),
    janitorRoomCount: cleanNonNegativeInt(raw.Old_janitorrooms),
    classroomCount: cleanNonNegativeInt(raw.Old_ClassRoomsCount),
    computerRoomCount: cleanNonNegativeInt(raw.Old_Computerrooms),
    isShahed: cleanOptionalBool(raw.Old_Shahed),
    isQuranic: cleanOptionalBool(raw.Old_MadaresGhorani),
  };
}

function parseMinimalFullUnit(raw: Record<string, unknown>): ParsedUnitInput | null {
  const unitCode = cleanCode(raw.code);
  const name = cleanText(raw.desc, 200);
  if (!unitCode || !name) return null;
  const isActive = raw.active !== false;

  return {
    externalKey: cleanUuid(raw.key),
    dependencyParentKey: null,
    unitCode,
    parentUnitCode: null,
    name,
    unitType: "school",
    unitSubtype: null,
    province: null,
    district: null,
    educationLevel: cleanText(raw.periodDesc, 64),
    modality: null,
    subModality: null,
    genderType: null,
    shiftType: null,
    subShiftType: null,
    locationType: null,
    annexStatus: null,
    governanceType: null,
    schoolGrade: null,
    complexType: null,
    activityStatus: isActive ? "فعال" : "غیرفعال",
    isActive,
    studentCountTotal: null,
    studentCount: null,
    dormStudentCount: null,
    inclusiveStudentCount: null,
    labCount: null,
    workshopCount: null,
    siteComputerCount: null,
    kitchenCount: null,
    diningHallCount: null,
    janitorRoomCount: null,
    classroomCount: null,
    computerRoomCount: null,
    isShahed: null,
    isQuranic: null,
  };
}

function analyzePayload(input: OrgUnitImportInput): AnalyzedPayload {
  const format = detectHrmJsonFormat(input.payload);
  const scope: OrgUnitImportScope = input.scope ?? "all";
  const skipZeroHours = input.skipZeroHours ?? true;
  const warningMap = new Map<string, number>();
  const addWarning = (message: string) => {
    warningMap.set(message, (warningMap.get(message) ?? 0) + 1);
  };

  const unitsByCode = new Map<string, ParsedUnitInput>();
  const needs: ParsedNeedInput[] = [];
  const signifs: ParsedSignifInput[] = [];
  let zeroNeedCount = 0;

  if (format === "org_units_raw") {
    const items = (input.payload as { items: Array<Record<string, unknown>> }).items;
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const parsed = parseRawOrgUnit(raw);
      if (!parsed) {
        addWarning("واحد بدون کد یا نام نادیده گرفته شد");
        continue;
      }
      if (scope === "active_only" && !parsed.isActive) continue;
      if (unitsByCode.has(parsed.unitCode)) {
        addWarning("کد واحد تکراری در فایل ورودی");
      }
      unitsByCode.set(parsed.unitCode, parsed);
    }
    return {
      format,
      units: Array.from(unitsByCode.values()),
      needs: [],
      zeroNeedCount: 0,
      signifs: [],
      rawFullPayload: null,
      warnings: Array.from(warningMap.entries()).map(([message, count]) => ({
        message,
        count,
      })),
    };
  }

  const fullPayload = input.payload as RawHrmFullPayload & {
    units: Array<Record<string, unknown>>;
  };
  for (const unit of fullPayload.units) {
    if (!unit || typeof unit !== "object") continue;
    const parsedUnit = parseMinimalFullUnit(unit);
    if (!parsedUnit) {
      addWarning("واحد بدون کد یا نام نادیده گرفته شد");
      continue;
    }
    if (scope === "active_only" && !parsedUnit.isActive) continue;
    unitsByCode.set(parsedUnit.unitCode, parsedUnit);

    const needEntities =
      (unit.needHours as { entities?: Array<Record<string, unknown>> } | null)
        ?.entities ?? [];
    for (const row of needEntities) {
      if (!row || typeof row !== "object") continue;
      const rawKey = row.Key;
      const externalKey = cleanCode(rawKey, 64);
      if (!externalKey) {
        addWarning("ردیف نیاز ساعت بدون شناسه Key نادیده گرفته شد");
        continue;
      }
      const hours = Number(row.Hours ?? 0);
      if (!Number.isFinite(hours) || hours < 0) {
        addWarning("ردیف نیاز ساعت با مقدار نامعتبر نادیده گرفته شد");
        continue;
      }
      if (hours === 0) {
        zeroNeedCount += 1;
        if (skipZeroHours) continue;
      }
      const positionTitle = normalizeHrmCatalogKey(
        typeof row.OrgPositionDescription === "string"
          ? row.OrgPositionDescription
          : ""
      );
      if (!positionTitle) {
        addWarning("ردیف نیاز ساعت بدون عنوان سمت نادیده گرفته شد");
        continue;
      }
      const disciplineName = resolveHrmDisciplineName(
        typeof row.TeachingFieldDescription === "string"
          ? row.TeachingFieldDescription
          : "",
        typeof row.TeachingGroupDescription === "string"
          ? row.TeachingGroupDescription
          : ""
      );
      needs.push({
        externalKey,
        unitCode: parsedUnit.unitCode,
        unitExternalKey: parsedUnit.externalKey,
        positionTitle,
        disciplineName,
        requiredHours: Math.min(2000, hours),
        notes: cleanText(row.NeedHoursUnitsDescription, 1000),
      });
    }

    const signifEntities =
      (
        unit.signifDetails as
          | { entities?: Array<Record<string, unknown>> }
          | null
      )?.entities ?? [];
    for (const row of signifEntities) {
      if (!row || typeof row !== "object") continue;
      const externalKey = cleanCode(row.Key, 64);
      if (!externalKey) {
        addWarning("ردیف ابلاغ بدون شناسه Key نادیده گرفته شد");
        continue;
      }
      const hours = Number(row.Hours ?? 0);
      if (!Number.isFinite(hours) || hours < 0) {
        addWarning("ردیف ابلاغ با ساعت نامعتبر نادیده گرفته شد");
        continue;
      }
      // HRM's Username is the registrar/operator account, NOT the employee's national code.
      // EmployeesID is the employee's canonical personnel code.
      const personnelCode = cleanCode(row.EmployeesID, 32).replace(/\D/g, "");
      const hourType = mapHrmHourType(
        row.TeachingHourTypeCode as number | string | null | undefined,
        typeof row.TeachingHourTypeDescription === "string"
          ? row.TeachingHourTypeDescription
          : null
      );
      if (!hourType.isKnown) {
        addWarning(`نوع ساعت ناشناخته در ابلاغ (کد ${hourType.code})`);
      }
      const positionTitle = normalizeHrmCatalogKey(
        typeof row.OrgPositionDescription === "string"
          ? row.OrgPositionDescription
          : ""
      );
      const disciplineName = resolveHrmDisciplineName(
        typeof row.TeachingFieldDescription === "string"
          ? row.TeachingFieldDescription
          : "",
        typeof row.TeachingGroupDescription === "string"
          ? row.TeachingGroupDescription
          : ""
      );
      const firstName = cleanText(row.Name) ?? "";
      const lastName = cleanText(row.LastName) ?? "";
      const fullName = `${firstName} ${lastName}`.trim() || "نامشخص";
      const headerKey = cleanCode(row.SignificationHeaderKey, 64) || null;

      signifs.push({
        externalKey,
        unitCode: parsedUnit.unitCode,
        unitExternalKey: parsedUnit.externalKey,
        personnelCode,
        fullName,
        positionTitle,
        disciplineName,
        hourTypeCode: hourType.code,
        hourTypeLabel: hourType.label,
        hourBucket: hourType.bucket,
        hourTypeKnown: hourType.isKnown,
        hours: Math.min(200, hours),
        startDate: cleanDate(row.StartDate),
        endDate: cleanDate(row.EndDate),
        decreeNumber: headerKey,
        extraData: {
          hrmSignificationDetailKey: externalKey,
          hrmHourTypeCode: hourType.code,
          hrmHourTypeLabel: hourType.label,
          ...(typeof row.OccupationConditionDesc === "string" &&
          row.OccupationConditionDesc.trim()
            ? {
                occupationCondition: normalizePersianText(
                  row.OccupationConditionDesc
                ),
              }
            : {}),
          ...(typeof row.SalaryConditionDesc === "string" &&
          row.SalaryConditionDesc.trim()
            ? {
                salaryCondition: normalizePersianText(row.SalaryConditionDesc),
              }
            : {}),
        },
      });
    }
  }

  return {
    format,
    units: Array.from(unitsByCode.values()),
    needs,
    zeroNeedCount,
    signifs,
    rawFullPayload: fullPayload,
    warnings: Array.from(warningMap.entries()).map(([message, count]) => ({
      message,
      count,
    })),
  };
}

function unitSourceChanges(
  incoming: ParsedUnitInput,
  existing: OrgUnitRow,
  isFullFormat: boolean
): Record<string, unknown> {
  const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
  const changes: Record<string, unknown> = {};

  const put = (field: string, nextVal: unknown, curVal: unknown) => {
    if (overrides.has(field)) return;
    if (nextVal === null || nextVal === undefined) return;
    if (nextVal === curVal) return;
    changes[field] = nextVal;
  };

  put("externalKey", incoming.externalKey, existing.externalKey);
  put("unitCode", incoming.unitCode, existing.unitCode);
  put("name", incoming.name, existing.name);
  put("educationLevel", incoming.educationLevel, existing.educationLevel);
  put("activityStatus", incoming.activityStatus, existing.activityStatus);
  put("isActive", incoming.isActive, existing.isActive);

  // Full export lacks detailed org-unit metadata; never overwrite unitType or facilities from it.
  if (!isFullFormat) {
    put("parentUnitCode", incoming.parentUnitCode, existing.parentUnitCode);
    put("unitType", incoming.unitType, existing.unitType);
    put("unitSubtype", incoming.unitSubtype, existing.unitSubtype);
    put("province", incoming.province, existing.province);
    put("district", incoming.district, existing.district);
    put("modality", incoming.modality, existing.modality);
    put("subModality", incoming.subModality, existing.subModality);
    put("dependencyParentKey", incoming.dependencyParentKey, existing.dependencyParentKey);
    put("genderType", incoming.genderType, existing.genderType);
    put("shiftType", incoming.shiftType, existing.shiftType);
    put("subShiftType", incoming.subShiftType, existing.subShiftType);
    put("locationType", incoming.locationType, existing.locationType);
    put("annexStatus", incoming.annexStatus, existing.annexStatus);
    put("governanceType", incoming.governanceType, existing.governanceType);
    put("schoolGrade", incoming.schoolGrade, existing.schoolGrade);
    put("complexType", incoming.complexType, existing.complexType);
    put(
      "studentCountTotal",
      incoming.studentCountTotal,
      existing.studentCountTotal
    );
    put("studentCount", incoming.studentCount, existing.studentCount);
    put("dormStudentCount", incoming.dormStudentCount, existing.dormStudentCount);
    put(
      "inclusiveStudentCount",
      incoming.inclusiveStudentCount,
      existing.inclusiveStudentCount
    );
    put("labCount", incoming.labCount, existing.labCount);
    put("workshopCount", incoming.workshopCount, existing.workshopCount);
    put(
      "siteComputerCount",
      incoming.siteComputerCount,
      existing.siteComputerCount
    );
    put("kitchenCount", incoming.kitchenCount, existing.kitchenCount);
    put("diningHallCount", incoming.diningHallCount, existing.diningHallCount);
    put("janitorRoomCount", incoming.janitorRoomCount, existing.janitorRoomCount);
    put("classroomCount", incoming.classroomCount, existing.classroomCount);
    put("computerRoomCount", incoming.computerRoomCount, existing.computerRoomCount);
    put("isShahed", incoming.isShahed, existing.isShahed);
    put("isQuranic", incoming.isQuranic, existing.isQuranic);
  }

  return changes;
}

function findExistingUnit(
  incoming: ParsedUnitInput,
  byExtKey: Map<string, OrgUnitRow>,
  byCode: Map<string, OrgUnitRow>
): OrgUnitRow | undefined {
  if (incoming.externalKey) {
    const byExt = byExtKey.get(incoming.externalKey);
    if (byExt) return byExt;
  }
  return byCode.get(incoming.unitCode);
}

/** Preview an HRM org-unit or full-report JSON import without writing to the database. */
export async function previewOrgUnitImport(
  actor: SessionUser | null | undefined,
  input: OrgUnitImportInput
): Promise<OrgUnitImportPreview> {
  requirePermission(actor, "org_units:edit");
  const analyzed = analyzePayload(input);
  const includeAssignments = input.includeAssignments ?? true;

  if (analyzed.format === "units_full" && !input.academicYearId) {
    throw new ValidationError("برای ورود گزارش کامل، انتخاب سال تحصیلی الزامی است.");
  }

  const existingUnits = await db
    .select()
    .from(orgUnits)
    .where(isNull(orgUnits.deletedAt));
  const unitByExtKey = new Map<string, OrgUnitRow>();
  const unitByCode = new Map<string, OrgUnitRow>();
  for (const u of existingUnits) {
    if (u.externalKey) unitByExtKey.set(u.externalKey.toLowerCase(), u);
    unitByCode.set(u.unitCode, u);
  }

  let newUnitsCount = 0;
  let existingUnitsCount = 0;
  for (const unit of analyzed.units) {
    if (findExistingUnit(unit, unitByExtKey, unitByCode)) {
      existingUnitsCount += 1;
    } else {
      newUnitsCount += 1;
    }
  }

  let newNeedRows = 0;
  let existingNeedRows = 0;
  let matchedSignifRows = 0;
  let unmatchedSignifRows = 0;
  let missingPersonnelCodeSignifRows = 0;
  const unmatchedPersonnelSample: UnmatchedAssignmentSample[] = [];

  if (analyzed.format === "units_full" && input.academicYearId) {
    const [year] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, input.academicYearId))
      .limit(1);
    if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");

    const existingNeeds = await db
      .select({ externalKey: unitStaffingNeeds.externalKey })
      .from(unitStaffingNeeds)
      .where(
        and(
          eq(unitStaffingNeeds.academicYearId, input.academicYearId),
          isNull(unitStaffingNeeds.deletedAt)
        )
      );
    const needKeys = new Set(
      existingNeeds
        .map((n) => n.externalKey)
        .filter((k): k is string => Boolean(k))
    );
    for (const need of analyzed.needs) {
      if (needKeys.has(need.externalKey)) existingNeedRows += 1;
      else newNeedRows += 1;
    }

    if (includeAssignments && analyzed.signifs.length > 0) {
      const existingPersonnel = await db
        .select({ personnelCode: personnel.personnelCode })
        .from(personnel)
        .where(isNull(personnel.deletedAt));
      const personnelCodes = new Set(
        existingPersonnel
          .map((p) => (p.personnelCode ? cleanCode(p.personnelCode, 32).replace(/\D/g, "") : ""))
          .filter(Boolean)
      );
      for (const s of analyzed.signifs) {
        if (!s.personnelCode) {
          missingPersonnelCodeSignifRows += 1;
          if (unmatchedPersonnelSample.length < 20) {
            unmatchedPersonnelSample.push({
              unitCode: s.unitCode,
              fullName: s.fullName,
              personnelCode: "—",
              reason: "missing_personnel_code",
            });
          }
        } else if (personnelCodes.has(s.personnelCode)) {
          matchedSignifRows += 1;
        } else {
          unmatchedSignifRows += 1;
          if (unmatchedPersonnelSample.length < 20) {
            unmatchedPersonnelSample.push({
              unitCode: s.unitCode,
              fullName: s.fullName,
              personnelCode: s.personnelCode,
              reason: "personnel_not_found",
            });
          }
        }
      }
    }
  }

  return {
    format: analyzed.format,
    totalUnits: analyzed.units.length,
    newUnitsCount,
    existingUnitsCount,
    totalNeedRows: analyzed.needs.length + (input.skipZeroHours ?? true ? analyzed.zeroNeedCount : 0),
    acceptedNeedRows: analyzed.needs.length,
    skippedZeroNeedRows: input.skipZeroHours ?? true ? analyzed.zeroNeedCount : 0,
    newNeedRows,
    existingNeedRows,
    totalSignifRows: includeAssignments ? analyzed.signifs.length : 0,
    matchedSignifRows,
    unmatchedSignifRows,
    missingPersonnelCodeSignifRows,
    unmatchedPersonnelSample,
    warnings: analyzed.warnings,
  };
}

/**
 * Import an HRM org-units-raw.json or all-units-full.json payload transactionally.
 * Records an ingestion_runs entry and an append-only audit log event.
 */
export async function importOrgUnitsFromJson(
  actor: SessionUser | null | undefined,
  input: OrgUnitImportInput,
  ipAddress?: string
): Promise<OrgUnitImportOutcome> {
  requirePermission(actor, "org_units:edit");
  const analyzed = analyzePayload(input);
  const includeAssignments = input.includeAssignments ?? true;
  const skipZeroHours = input.skipZeroHours ?? true;
  const isFullFormat = analyzed.format === "units_full";

  if (isFullFormat && !input.academicYearId) {
    throw new ValidationError("برای ورود گزارش کامل، انتخاب سال تحصیلی الزامی است.");
  }

  if (isFullFormat && input.academicYearId) {
    const [year] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, input.academicYearId))
      .limit(1);
    if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");
  }

  // Ensure HRM catalogs exist idempotently before opening the main write transaction.
  let positionIdByTitle = new Map<string, string>();
  let positionRoleById = new Map<string, (typeof positionCatalog.$inferSelect)["roleType"]>();
  let disciplineIdByCompact = new Map<string, string>();

  if (isFullFormat && analyzed.rawFullPayload) {
    const catalogResult = await ensureHrmCatalogs(
      extractHrmCatalogsFromPayload(analyzed.rawFullPayload)
    );
    positionIdByTitle = catalogResult.positionIdByTitle;

    const allPos = await db
      .select({ id: positionCatalog.id, roleType: positionCatalog.roleType })
      .from(positionCatalog);
    for (const p of allPos) positionRoleById.set(p.id, p.roleType);

    const allDisc = await db
      .select({
        id: teachingDisciplines.id,
        name: teachingDisciplines.name,
        aliases: teachingDisciplines.aliases,
      })
      .from(teachingDisciplines);
    for (const d of allDisc) {
      disciplineIdByCompact.set(compactHrmCatalogKey(d.name), d.id);
      for (const alias of d.aliases ?? []) {
        const aliasKey = compactHrmCatalogKey(alias);
        if (aliasKey && !disciplineIdByCompact.has(aliasKey)) {
          disciplineIdByCompact.set(aliasKey, d.id);
        }
      }
    }
  }

  const runId = randomUUID();

  return withAudit(
    async (tx) => {
      const existingUnits = await tx
        .select()
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt));
      const unitByExtKey = new Map<string, OrgUnitRow>();
      const unitByCode = new Map<string, OrgUnitRow>();
      for (const u of existingUnits) {
        if (u.externalKey) unitByExtKey.set(u.externalKey.toLowerCase(), u);
        unitByCode.set(u.unitCode, u);
      }

      let unitsInserted = 0;
      let unitsUpdated = 0;
      let unitsSkipped = 0;

      for (const incoming of analyzed.units) {
        const existing = findExistingUnit(incoming, unitByExtKey, unitByCode);
        if (!existing) {
          const [created] = await tx
            .insert(orgUnits)
            .values({
              externalKey: incoming.externalKey,
              dependencyParentKey: incoming.dependencyParentKey,
              unitCode: incoming.unitCode,
              parentUnitCode: incoming.parentUnitCode,
              name: incoming.name,
              unitType: incoming.unitType,
              unitSubtype: incoming.unitSubtype,
              province: incoming.province,
              district: incoming.district,
              educationLevel: incoming.educationLevel,
              modality: incoming.modality,
              subModality: incoming.subModality,
              genderType: incoming.genderType,
              shiftType: incoming.shiftType,
              subShiftType: incoming.subShiftType,
              locationType: incoming.locationType,
              annexStatus: incoming.annexStatus,
              governanceType: incoming.governanceType,
              schoolGrade: incoming.schoolGrade,
              complexType: incoming.complexType,
              activityStatus: incoming.activityStatus,
              isActive: incoming.isActive,
              studentCountTotal: incoming.studentCountTotal ?? 0,
              studentCount: incoming.studentCount ?? 0,
              dormStudentCount: incoming.dormStudentCount ?? 0,
              inclusiveStudentCount: incoming.inclusiveStudentCount ?? 0,
              labCount: incoming.labCount ?? 0,
              workshopCount: incoming.workshopCount ?? 0,
              siteComputerCount: incoming.siteComputerCount ?? 0,
              kitchenCount: incoming.kitchenCount ?? 0,
              diningHallCount: incoming.diningHallCount ?? 0,
              janitorRoomCount: incoming.janitorRoomCount ?? 0,
              classroomCount: incoming.classroomCount ?? 0,
              computerRoomCount: incoming.computerRoomCount ?? 0,
              isShahed: incoming.isShahed ?? false,
              isQuranic: incoming.isQuranic ?? false,
              sourceMeta: {
                sourceType: "automated_connector",
                manualOverrides: [],
                lastRunId: runId,
              },
              createdBy: actor.id,
              updatedBy: actor.id,
            })
            .returning();
          if (created.externalKey) {
            unitByExtKey.set(created.externalKey.toLowerCase(), created);
          }
          unitByCode.set(created.unitCode, created);
          unitsInserted += 1;
          continue;
        }

        const changes = unitSourceChanges(incoming, existing, isFullFormat);
        if (Object.keys(changes).length === 0) {
          unitsSkipped += 1;
          continue;
        }

        const [saved] = await tx
          .update(orgUnits)
          .set({
            ...changes,
            sourceMeta: {
              ...(existing.sourceMeta ?? {
                sourceType: "automated_connector",
                manualOverrides: [],
              }),
              lastRunId: runId,
            },
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(orgUnits.id, existing.id))
          .returning();
        if (saved.externalKey) {
          unitByExtKey.set(saved.externalKey.toLowerCase(), saved);
        }
        unitByCode.set(saved.unitCode, saved);
        unitsUpdated += 1;
      }

      // Second pass: resolve dependencyParentKey -> parentSchoolId for annexes
      // (skipping rows where parentSchoolId was manually overridden).
      for (const unitRow of unitByExtKey.values()) {
        if (!unitRow.dependencyParentKey) continue;
        const overrides = new Set(unitRow.sourceMeta?.manualOverrides ?? []);
        if (overrides.has("parentSchoolId")) continue;
        const parentRow = unitByExtKey.get(unitRow.dependencyParentKey.toLowerCase());
        if (parentRow && parentRow.id !== unitRow.id && unitRow.parentSchoolId !== parentRow.id) {
          await tx
            .update(orgUnits)
            .set({ parentSchoolId: parentRow.id })
            .where(eq(orgUnits.id, unitRow.id));
          unitRow.parentSchoolId = parentRow.id;
        }
      }

      let needsInserted = 0;
      let needsUpdated = 0;
      let needsSkipped = 0;
      let assignmentsInserted = 0;
      let assignmentsUpdated = 0;
      let assignmentsSkipped = 0;
      let assignmentsUnmatched = 0;
      let assignmentsMissingPersonnelCode = 0;

      if (isFullFormat && input.academicYearId) {
        const yearId = input.academicYearId;

        // Upsert unit_staffing_needs by (academicYearId, externalKey)
        const existingNeeds = await tx
          .select()
          .from(unitStaffingNeeds)
          .where(
            and(
              eq(unitStaffingNeeds.academicYearId, yearId),
              isNull(unitStaffingNeeds.deletedAt)
            )
          );
        const needByExtKey = new Map<string, NeedRow>();
        for (const n of existingNeeds) {
          if (n.externalKey) needByExtKey.set(n.externalKey, n);
        }

        for (const need of analyzed.needs) {
          const unit =
            (need.unitExternalKey
              ? unitByExtKey.get(need.unitExternalKey.toLowerCase())
              : undefined) ?? unitByCode.get(need.unitCode);
          if (!unit) {
            needsSkipped += 1;
            continue;
          }
          const positionId = positionIdByTitle.get(need.positionTitle) ?? null;
          const roleType =
            (positionId ? positionRoleById.get(positionId) : undefined) ??
            inferHrmPositionSpec(need.positionTitle).roleType;
          const disciplineId = need.disciplineName
            ? (disciplineIdByCompact.get(
                compactHrmCatalogKey(need.disciplineName)
              ) ?? null)
            : null;
          const requiredHoursStr = need.requiredHours.toFixed(2);

          const existing = needByExtKey.get(need.externalKey);
          if (!existing) {
            const [created] = await tx
              .insert(unitStaffingNeeds)
              .values({
                externalKey: need.externalKey,
                academicYearId: yearId,
                orgUnitId: unit.id,
                roleType,
                positionId,
                teachingDisciplineId: disciplineId,
                requiredHours: requiredHoursStr,
                notes: need.notes,
                sourceMeta: {
                  sourceType: "automated_connector",
                  manualOverrides: [],
                  lastRunId: runId,
                },
                createdBy: actor.id,
                updatedBy: actor.id,
              })
              .returning();
            needByExtKey.set(need.externalKey, created);
            needsInserted += 1;
            continue;
          }

          const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
          const changes: Record<string, unknown> = {};
          const put = (field: string, nextVal: unknown, curVal: unknown) => {
            if (overrides.has(field)) return;
            if (nextVal === curVal) return;
            changes[field] = nextVal;
          };
          put("orgUnitId", unit.id, existing.orgUnitId);
          put("roleType", roleType, existing.roleType);
          put("positionId", positionId, existing.positionId);
          put("teachingDisciplineId", disciplineId, existing.teachingDisciplineId);
          put("requiredHours", requiredHoursStr, existing.requiredHours);
          if (need.notes !== null) put("notes", need.notes, existing.notes);

          if (Object.keys(changes).length === 0) {
            needsSkipped += 1;
            continue;
          }

          const [saved] = await tx
            .update(unitStaffingNeeds)
            .set({
              ...changes,
              sourceMeta: {
                ...(existing.sourceMeta ?? {
                  sourceType: "automated_connector",
                  manualOverrides: [],
                }),
                lastRunId: runId,
              },
              updatedAt: new Date(),
              updatedBy: actor.id,
            })
            .where(eq(unitStaffingNeeds.id, existing.id))
            .returning();
          needByExtKey.set(need.externalKey, saved);
          needsUpdated += 1;
        }

        // Upsert assignments from signifDetails when enabled
        if (includeAssignments && analyzed.signifs.length > 0) {
          const allPersonnel = await tx
            .select({ id: personnel.id, personnelCode: personnel.personnelCode })
            .from(personnel)
            .where(isNull(personnel.deletedAt));
          const personnelIdByCode = new Map<string, string>();
          for (const p of allPersonnel) {
            const normalizedCode = p.personnelCode
              ? cleanCode(p.personnelCode, 32).replace(/\D/g, "")
              : "";
            if (normalizedCode) personnelIdByCode.set(normalizedCode, p.id);
          }

          const existingAssignments = await tx
            .select()
            .from(assignments)
            .where(
              and(
                eq(assignments.academicYearId, yearId),
                ne(assignments.status, "draft"),
                isNull(assignments.deletedAt)
              )
            );
          const assignmentByExtKey = new Map<string, AssignmentRow>();
          for (const a of existingAssignments) {
            const key = (a.extraData as Record<string, unknown> | null)
              ?.hrmSignificationDetailKey;
            if (typeof key === "string" && key) {
              assignmentByExtKey.set(key, a);
            }
          }

          for (const s of analyzed.signifs) {
            if (!s.personnelCode) {
              assignmentsMissingPersonnelCode += 1;
              continue;
            }
            const personnelId = personnelIdByCode.get(s.personnelCode);
            if (!personnelId) {
              assignmentsUnmatched += 1;
              continue;
            }
            const unit =
              (s.unitExternalKey
                ? unitByExtKey.get(s.unitExternalKey.toLowerCase())
                : undefined) ?? unitByCode.get(s.unitCode);
            if (!unit) {
              assignmentsSkipped += 1;
              continue;
            }

            const positionId = s.positionTitle
              ? (positionIdByTitle.get(s.positionTitle) ?? null)
              : null;
            const roleType =
              (positionId ? positionRoleById.get(positionId) : undefined) ??
              inferHrmPositionSpec(s.positionTitle).roleType;
            const disciplineId = s.disciplineName
              ? (disciplineIdByCompact.get(
                  compactHrmCatalogKey(s.disciplineName)
                ) ?? null)
              : null;

            const obligatedHours =
              s.hourBucket === "obligated" ? s.hours.toFixed(2) : "0.00";
            const nonObligatedHours =
              s.hourBucket === "non_obligated" ? s.hours.toFixed(2) : "0.00";

            const existing = assignmentByExtKey.get(s.externalKey);
            if (!existing) {
              const [created] = await tx
                .insert(assignments)
                .values({
                  academicYearId: yearId,
                  personnelId,
                  orgUnitId: unit.id,
                  roleType,
                  positionId,
                  teachingDisciplineId: disciplineId,
                  decreeNumber: s.decreeNumber,
                  obligatedHours,
                  nonObligatedHours,
                  status: "active",
                  startDate: s.startDate,
                  endDate: s.endDate,
                  extraData: s.extraData,
                  sourceMeta: {
                    sourceType: "automated_connector",
                    manualOverrides: [],
                    lastRunId: runId,
                  },
                  createdBy: actor.id,
                  updatedBy: actor.id,
                })
                .returning();
              assignmentByExtKey.set(s.externalKey, created);
              assignmentsInserted += 1;
              continue;
            }

            const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
            const changes: Record<string, unknown> = {};
            const put = (field: string, nextVal: unknown, curVal: unknown) => {
              if (overrides.has(field)) return;
              if (nextVal instanceof Date && curVal instanceof Date) {
                if (nextVal.getTime() === curVal.getTime()) return;
              } else if (nextVal === curVal) {
                return;
              }
              changes[field] = nextVal;
            };
            put("personnelId", personnelId, existing.personnelId);
            put("orgUnitId", unit.id, existing.orgUnitId);
            put("roleType", roleType, existing.roleType);
            put("positionId", positionId, existing.positionId);
            put(
              "teachingDisciplineId",
              disciplineId,
              existing.teachingDisciplineId
            );
            put("decreeNumber", s.decreeNumber, existing.decreeNumber);
            put("obligatedHours", obligatedHours, existing.obligatedHours);
            put(
              "nonObligatedHours",
              nonObligatedHours,
              existing.nonObligatedHours
            );
            if (s.startDate) put("startDate", s.startDate, existing.startDate);
            if (s.endDate) put("endDate", s.endDate, existing.endDate);

            if (Object.keys(changes).length === 0) {
              assignmentsSkipped += 1;
              continue;
            }

            const [saved] = await tx
              .update(assignments)
              .set({
                ...changes,
                extraData: {
                  ...(existing.extraData ?? {}),
                  ...s.extraData,
                },
                sourceMeta: {
                  ...(existing.sourceMeta ?? {
                    sourceType: "automated_connector",
                    manualOverrides: [],
                  }),
                  lastRunId: runId,
                },
                updatedAt: new Date(),
                updatedBy: actor.id,
              })
              .where(eq(assignments.id, existing.id))
              .returning();
            assignmentByExtKey.set(s.externalKey, saved);
            assignmentsUpdated += 1;
          }
        }
      }

      const totalInserted =
        unitsInserted + needsInserted + assignmentsInserted;
      const totalUpdated = unitsUpdated + needsUpdated + assignmentsUpdated;
      const totalErrors =
        assignmentsUnmatched + assignmentsMissingPersonnelCode;

      await tx.insert(ingestionRuns).values({
        id: runId,
        sourceType: "automated_connector",
        mode: "partial",
        targetEntity: "org_units",
        filename: input.filename?.slice(0, 255) ?? null,
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        errorCount: totalErrors,
        summary: {
          format: analyzed.format,
          scope: input.scope ?? "all",
          skipZeroHours,
          includeAssignments,
          unitsInserted,
          unitsUpdated,
          unitsSkipped,
          needsInserted,
          needsUpdated,
          needsSkipped,
          needsZeroSkipped: skipZeroHours ? analyzed.zeroNeedCount : 0,
          assignmentsInserted,
          assignmentsUpdated,
          assignmentsSkipped,
          assignmentsUnmatched,
          assignmentsMissingPersonnelCode,
          warnings: analyzed.warnings,
        },
        executedBy: actor.id,
      });

      return {
        runId,
        format: analyzed.format,
        unitsInserted,
        unitsUpdated,
        unitsSkipped,
        needsInserted,
        needsUpdated,
        needsSkipped,
        needsZeroSkipped: skipZeroHours ? analyzed.zeroNeedCount : 0,
        assignmentsInserted,
        assignmentsUpdated,
        assignmentsSkipped,
        assignmentsUnmatched,
        assignmentsMissingPersonnelCode,
        warnings: analyzed.warnings,
      };
    },
    (result) => ({
      actorId: actor.id,
      action: "org_unit.import",
      module: "org_units",
      entityId: result.runId,
      metadata: {
        format: result.format,
        unitsInserted: result.unitsInserted,
        unitsUpdated: result.unitsUpdated,
        needsInserted: result.needsInserted,
        needsUpdated: result.needsUpdated,
        assignmentsInserted: result.assignmentsInserted,
        assignmentsUnmatched: result.assignmentsUnmatched,
      },
      ipAddress,
    })
  );
}
