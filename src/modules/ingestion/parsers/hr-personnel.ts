import { parseJalaliDate } from "@/core/jalali";
import {
  normalizeDigits,
  normalizePersianText,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";

export interface ParsedHrPersonnelRecord {
  rowNumber: number;
  nationalCode: string;
  personnelCode: string;
  firstName: string;
  lastName: string;
  fatherName: string | null;
  gender: "مرد" | "زن" | null;
  staffCategory: "school_staff" | "admin_staff" | "both";
  employmentType: string | null;
  employmentStatus: string;
  currentStatus: string | null;
  employmentState: string | null;
  payrollStatus: string | null;
  mobile: string | null;
  phone: string | null;
  birthDate: Date | null;
  serviceYears: number | null;
  serviceMonths: number | null;
  serviceDays: number | null;
  degree: string | null;
  studyField: string | null;
  occupationalCategory: string | null;
  primaryJobFamily: string | null;
  currentJobFamily: string | null;
  teachingJobFamily: string | null;
  primaryPostTitle: string | null;
  educationalPostTitle: string | null;
  rawTeachingDiscipline: string | null;
  rawOrgUnitName: string | null;
  extraData: Record<string, unknown>;
  warnings: string[];
}

export interface RejectedHrPersonnelRow {
  rowNumber: number;
  personnelCode: string | null;
  fullName: string;
  rawNationalCode: string | null;
  employmentStatus: string | null;
  reason: string;
}

export interface ParseHrPersonnelCsvResult {
  records: ParsedHrPersonnelRecord[];
  rejectedRows: RejectedHrPersonnelRow[];
}

function splitCsvLines(rawCsv: string): string[][] {
  const clean = rawCsv.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === "," && !inQuotes) {
      currentRow.push(currentCell);
      currentCell = "";
      continue;
    }
    if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && clean[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
      continue;
    }
    currentCell += ch;
  }

  currentRow.push(currentCell);
  if (currentRow.some((cell) => cell.trim() !== "")) {
    rows.push(currentRow);
  }
  return rows;
}

function stripDecimalZero(raw: string | undefined): string {
  const clean = normalizeDigits(raw ?? "").trim();
  return clean.replace(/\.0+$/, "");
}

function cleanOptionalText(raw: string | undefined): string | null {
  const clean = normalizePersianText(raw ?? "");
  if (!clean || clean === "نامشخص") return null;
  return clean;
}

function parseOptionalInt(raw: string | undefined): number | null {
  const stripped = stripDecimalZero(raw);
  if (!stripped) return null;
  const parsed = Number.parseInt(stripped, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function extractPhoneDigits(raw: string | undefined): {
  digits: string;
  hadText: boolean;
} {
  const norm = normalizePersianText(raw ?? "");
  if (!norm) return { digits: "", hadText: false };
  const withoutFloat = norm.replace(/\.0+$/, "");
  const digits = withoutFloat.replace(/\D/g, "");
  const nonPhoneChars = withoutFloat.replace(/[\d\s\-_()/]/g, "");
  return { digits, hadText: nonPhoneChars.length > 0 };
}

function normalizePhoneCandidate(digits: string): {
  kind: "mobile" | "landline" | "empty";
  value: string | null;
  warning?: string;
} {
  if (!digits || digits === "0") {
    return { kind: "empty", value: null };
  }

  let candidate = digits;
  if (candidate.length === 10 && candidate.startsWith("9")) {
    candidate = `0${candidate}`;
  } else if (candidate.length === 10 && !candidate.startsWith("0")) {
    // 10-digit area-coded landline exported as float (e.g. 1144635445 -> 01144635445)
    candidate = `0${candidate}`;
  }

  if (candidate === "09000000000" || /^0{6,}$/.test(candidate)) {
    return { kind: "empty", value: null, warning: "شماره تماس ساختگی است" };
  }

  const mobCheck = validateIranianMobile(candidate);
  if (mobCheck.valid) {
    return { kind: "mobile", value: mobCheck.normalized };
  }

  if (candidate.length < 7) {
    return {
      kind: "landline",
      value: candidate,
      warning: "شماره تلفن ناقص یا کوتاه است",
    };
  }

  return { kind: "landline", value: candidate };
}

function resolveContacts(
  rawPhone: string | undefined,
  rawMobile: string | undefined,
  warnings: string[]
): { phone: string | null; mobile: string | null } {
  const pInfo = extractPhoneDigits(rawPhone);
  const mInfo = extractPhoneDigits(rawMobile);
  const pNorm = normalizePhoneCandidate(pInfo.digits);
  const mNorm = normalizePhoneCandidate(mInfo.digits);

  if (pInfo.hadText || mInfo.hadText) {
    warnings.push("فیلد تماس شامل متن غیرعددی بود");
  }
  if (pNorm.warning) warnings.push(pNorm.warning);
  if (mNorm.warning) warnings.push(mNorm.warning);

  // Recover swapped columns (mobile entered under phone and landline under mobile)
  if (mNorm.kind === "landline" && pNorm.kind === "mobile") {
    warnings.push("شماره تلفن و موبایل در فایل مبدأ جابه‌جا ثبت شده بودند");
    return { phone: mNorm.value, mobile: pNorm.value };
  }

  let finalMobile: string | null = null;
  let finalPhone: string | null = null;

  if (mNorm.kind === "mobile") {
    finalMobile = mNorm.value;
  } else if (mNorm.kind === "landline") {
    finalPhone = mNorm.value;
  }

  if (pNorm.kind === "landline" && !finalPhone) {
    finalPhone = pNorm.value;
  } else if (pNorm.kind === "mobile") {
    if (!finalMobile) {
      finalMobile = pNorm.value;
    } else if (!finalPhone) {
      finalPhone = pNorm.value;
    }
  }

  return { phone: finalPhone, mobile: finalMobile };
}

function inferStaffCategory(
  primaryPost: string | null,
  teachingJobFamily: string | null,
  rawOrgUnit: string | null
): "school_staff" | "admin_staff" | "both" {
  const isAdminPost =
    rawOrgUnit === "ریاست" ||
    Boolean(primaryPost && /^(کارشناس|رئیس کانون)/.test(primaryPost));
  if (isAdminPost) {
    return teachingJobFamily ? "both" : "admin_staff";
  }
  return "school_staff";
}

function buildColumnMap(headerRow: string[]) {
  const colIndex = new Map<string, number>();
  headerRow.forEach((h, idx) => {
    const normalized = normalizePersianText(h);
    if (normalized) colIndex.set(normalized, idx);
  });

  const findCol = (...names: string[]): number => {
    for (const name of names) {
      const idx = colIndex.get(normalizePersianText(name));
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  return {
    firstName: findCol("نام"),
    lastName: findCol("نام خانوادگی", "نام خانوادگي"),
    fatherName: findCol("نام پدر"),
    gender: findCol("جنسیت", "جنسيت"),
    personnelCode: findCol("شماره پرسنلی", "شماره پرسنلي", "کد پرسنلی"),
    nationalCode: findCol("کد ملی", "کد ملي"),
    employeeNumber: findCol("شماره مستخدم"),
    birthDate: findCol("تاریخ تولد", "تاريخ تولد"),
    veteranType: findCol("ایثارگری", "ايثارگري"),
    veteranRelation: findCol("نسبت با ایثارگر", "نسبت با ايثارگر"),
    veteranPercent: findCol("درصد ایثارگری", "درصد ايثارگري"),
    combatMonths: findCol("مدت رزمندگی", "مدت رزمندگي"),
    captivityMonths: findCol("مدت اسارت"),
    primaryJobFamily: findCol("رشته شغلی اصلی", "رشته شغلي اصلي"),
    occupationalCategory: findCol("رسته"),
    teachingJobFamily: findCol("رشته شغلی آموزشی", "رشته شغلي آموزشي"),
    primaryPostTitle: findCol("پست اصلی", "پست اصلي"),
    educationalPostTitle: findCol("پست آموزشی", "پست آموزشي"),
    degree: findCol("مدرک تحصیلی", "مدرک تحصيلي"),
    studyField: findCol("رشته تحصیلی", "رشته تحصيلي"),
    orgUnitName: findCol("واحد سازمانی", "واحد سازماني"),
    district: findCol("منطقه"),
    serviceYears: findCol("سابقه سال بازنشستگی", "سابقه سال بازنشستگي"),
    serviceMonths: findCol("سابقه ماه بازنشستگی", "سابقه ماه بازنشستگي"),
    serviceDays: findCol("سابقه روز بازنشستگی", "سابقه روز بازنشستگي"),
    currentStatus: findCol("وضعیت جاری", "وضعيت جاري"),
    employmentStatus: findCol("وضعیت اشتغال", "وضعيت اشتغال"),
    employmentState: findCol("حالت اشتغال"),
    payrollStatus: findCol("وضعیت حقوق بگیری", "وضعيت حقوق بگيري"),
    teachingDiscipline: findCol("رشته تدریس", "رشته تدريس"),
    employmentType: findCol("کد نوع استخدام"),
    phone: findCol("شماره تلفن"),
    mobile: findCol("شماره موبایل"),
  };
}

function cellAt(row: string[], idx: number): string | undefined {
  return idx >= 0 ? row[idx] : undefined;
}

/** Split a CSV export into raw rows; exposed so importers can patch cells first. */
export function splitHrCsvRows(rawCsv: string): string[][] {
  return splitCsvLines(rawCsv);
}

/**
 * Replace the national-code cell of the given data rows (1-based row numbers as
 * reported by the parser) so an operator can fix incomplete codes before import.
 */
export function applyNationalCodeCorrections(
  rows: string[][],
  corrections: Record<string, string>
): string[][] {
  if (rows.length < 2) return rows;
  const cols = buildColumnMap(rows[0]);
  if (cols.nationalCode < 0) return rows;

  const patched = rows.map((row) => [...row]);
  for (const [rowNumber, code] of Object.entries(corrections)) {
    const index = Number(rowNumber) - 1;
    if (!Number.isInteger(index) || index < 1 || index >= patched.length) continue;
    patched[index][cols.nationalCode] = code;
  }
  return patched;
}

/** Parse already-split rows so callers can correct cells before validation. */
export function parseHrPersonnelRows(
  rows: string[][]
): ParseHrPersonnelCsvResult {
  if (rows.length < 2) {
    return { records: [], rejectedRows: [] };
  }

  const cols = buildColumnMap(rows[0]);
  const records: ParsedHrPersonnelRecord[] = [];
  const rejectedRows: RejectedHrPersonnelRow[] = [];
  const seenNationalCodes = new Set<string>();
  const seenPersonnelCodes = new Set<string>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowNumber = r + 1;

    const firstName = normalizePersianText(cellAt(row, cols.firstName) ?? "");
    const lastName = normalizePersianText(cellAt(row, cols.lastName) ?? "");
    const fullName = `${firstName} ${lastName}`.trim();
    const personnelCode = stripDecimalZero(cellAt(row, cols.personnelCode));
    const employmentStatus =
      cleanOptionalText(cellAt(row, cols.employmentStatus)) ?? "شاغل";

    const rawNcDigits = stripDecimalZero(cellAt(row, cols.nationalCode)).replace(
      /\D/g,
      ""
    );
    // Only 8-10 digit national codes may lose 1-2 leading zeros in Excel; shorter stubs are invalid.
    const candidateNc =
      rawNcDigits.length >= 8 && rawNcDigits.length <= 10
        ? rawNcDigits.padStart(10, "0")
        : rawNcDigits;
    const ncValidation = validateIranianNationalCode(candidateNc);

    if (!firstName || !lastName || !personnelCode || !ncValidation.valid) {
      const reasons: string[] = [];
      if (!firstName || !lastName) reasons.push("نام یا نام خانوادگی ناقص است");
      if (!personnelCode) reasons.push("شماره پرسنلی وجود ندارد");
      if (!ncValidation.valid) reasons.push("کد ملی فاقد مقدار معتبر است");

      rejectedRows.push({
        rowNumber,
        personnelCode: personnelCode || null,
        fullName,
        rawNationalCode: rawNcDigits || null,
        employmentStatus,
        reason: reasons.join("؛ "),
      });
      continue;
    }

    if (
      seenNationalCodes.has(ncValidation.normalized) ||
      seenPersonnelCodes.has(personnelCode)
    ) {
      rejectedRows.push({
        rowNumber,
        personnelCode,
        fullName,
        rawNationalCode: rawNcDigits || null,
        employmentStatus,
        reason: "کد ملی یا شماره پرسنلی در همین فایل تکراری است",
      });
      continue;
    }
    seenNationalCodes.add(ncValidation.normalized);
    seenPersonnelCodes.add(personnelCode);

    const warnings: string[] = [];
    if (rawNcDigits.length < 10 && rawNcDigits.length >= 8) {
      warnings.push("صفرهای ابتدایی کد ملی بازیابی شد");
    }

    const rawGender = stripDecimalZero(cellAt(row, cols.gender));
    const gender: "مرد" | "زن" | null =
      rawGender === "1" ? "مرد" : rawGender === "2" ? "زن" : null;

    const rawBirth = stripDecimalZero(cellAt(row, cols.birthDate)).replace(
      /\D/g,
      ""
    );
    let birthDate: Date | null = null;
    if (/^\d{8}$/.test(rawBirth)) {
      try {
        birthDate = parseJalaliDate(rawBirth);
      } catch {
        warnings.push("تاریخ تولد نامعتبر است");
      }
    }

    const { phone, mobile } = resolveContacts(
      cellAt(row, cols.phone),
      cellAt(row, cols.mobile),
      warnings
    );

    const occupationalCategory = cleanOptionalText(
      cellAt(row, cols.occupationalCategory)
    );
    const primaryJobFamily = cleanOptionalText(
      cellAt(row, cols.primaryJobFamily)
    );
    const teachingJobFamily = cleanOptionalText(
      cellAt(row, cols.teachingJobFamily)
    );
    const primaryPostTitle = cleanOptionalText(
      cellAt(row, cols.primaryPostTitle)
    );
    const educationalPostTitle = cleanOptionalText(
      cellAt(row, cols.educationalPostTitle)
    );
    const currentStatus = cleanOptionalText(cellAt(row, cols.currentStatus));
    const employmentState = cleanOptionalText(cellAt(row, cols.employmentState));
    const payrollStatus = cleanOptionalText(cellAt(row, cols.payrollStatus));
    const rawTeachingDiscipline = cleanOptionalText(
      cellAt(row, cols.teachingDiscipline)
    );
    const rawOrgUnitName = cleanOptionalText(cellAt(row, cols.orgUnitName));

    if (employmentState?.startsWith("9")) {
      warnings.push("انتقال موقت به سایر واحدها");
    }
    if (currentStatus === "دانشجو متعهد خدمت") {
      warnings.push("دانشجو متعهد خدمت");
    }

    const employeeNumberRaw = stripDecimalZero(cellAt(row, cols.employeeNumber));
    const employeeNumber =
      employeeNumberRaw && !/^(0|1+)$/.test(employeeNumberRaw)
        ? employeeNumberRaw
        : null;

    const veteranType = cleanOptionalText(cellAt(row, cols.veteranType));
    const veteranRelation = cleanOptionalText(
      cellAt(row, cols.veteranRelation)
    );
    const veteranPercent = parseOptionalInt(cellAt(row, cols.veteranPercent));
    const combatMonths = parseOptionalInt(cellAt(row, cols.combatMonths));
    const captivityMonths = parseOptionalInt(cellAt(row, cols.captivityMonths));
    const district = cleanOptionalText(cellAt(row, cols.district));

    const extraData: Record<string, unknown> = {
      ...(employeeNumber ? { employeeNumber } : {}),
      ...(district ? { district } : {}),
      ...(rawOrgUnitName ? { rawOrgUnitName } : {}),
      ...(rawTeachingDiscipline ? { rawTeachingDiscipline } : {}),
      ...(veteranType ? { veteranType } : {}),
      ...(veteranRelation ? { veteranRelation } : {}),
      ...(veteranPercent ? { veteranPercent } : {}),
      ...(combatMonths ? { combatMonths } : {}),
      ...(captivityMonths ? { captivityMonths } : {}),
    };

    records.push({
      rowNumber,
      nationalCode: ncValidation.normalized,
      personnelCode,
      firstName,
      lastName,
      fatherName: cleanOptionalText(cellAt(row, cols.fatherName)),
      gender,
      staffCategory: inferStaffCategory(
        primaryPostTitle,
        teachingJobFamily,
        rawOrgUnitName
      ),
      employmentType: cleanOptionalText(cellAt(row, cols.employmentType)),
      employmentStatus,
      currentStatus,
      employmentState,
      payrollStatus,
      mobile,
      phone,
      birthDate,
      serviceYears: parseOptionalInt(cellAt(row, cols.serviceYears)),
      serviceMonths: parseOptionalInt(cellAt(row, cols.serviceMonths)),
      serviceDays: parseOptionalInt(cellAt(row, cols.serviceDays)),
      degree: cleanOptionalText(cellAt(row, cols.degree)),
      studyField: cleanOptionalText(cellAt(row, cols.studyField)),
      occupationalCategory,
      primaryJobFamily,
      currentJobFamily: primaryJobFamily,
      teachingJobFamily,
      primaryPostTitle,
      educationalPostTitle,
      rawTeachingDiscipline,
      rawOrgUnitName,
      extraData,
      warnings,
    });
  }

  return { records, rejectedRows };
}

/** Parse and cleanse a CSV export from the Ministry Personnel system. */
export function parseHrPersonnelCsv(rawCsv: string): ParseHrPersonnelCsvResult {
  return parseHrPersonnelRows(splitCsvLines(rawCsv));
}
