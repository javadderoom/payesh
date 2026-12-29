import { normalizePersianText } from "@/core/normalization";
import { ValidationError } from "@/core/rbac/permissions";
import {
  mapHrmHourType,
  normalizeHrmCatalogKey,
  resolveHrmDisciplineName,
  type RawHrmFullPayload,
} from "./hrm-catalogs";
import {
  cleanCode,
  cleanDate,
  cleanNonNegativeInt,
  cleanNonZeroUuid,
  cleanOptionalBool,
  cleanText,
  cleanUuid,
  type AnalyzedPayload,
  type HrmImportFormat,
  type OrgUnitImportInput,
  type OrgUnitImportScope,
  type ParsedNeedInput,
  type ParsedSignifInput,
  type ParsedUnitInput,
} from "./org-unit-import-types";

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

export function analyzePayload(input: OrgUnitImportInput): AnalyzedPayload {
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
      const externalKey = cleanCode(row.Key, 64);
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
