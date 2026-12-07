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

/** Parse and cleanse a CSV export from the Ministry Personnel system. */
export function parseHrPersonnelCsv(rawCsv: string): ParseHrPersonnelCsvResult {
  const rows = splitCsvLines(rawCsv);
  if (rows.length < 2) {
    return { records: [], rejectedRows: [] };
  }

  const headers = rows[0].map((h) => normalizePersianText(h));
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => {
    if (h) colIndex.set(h, idx);
  });

  const getCell = (row: string[], ...names: string[]): string | undefined => {
    for (const name of names) {
      const idx = colIndex.get(normalizePersianText(name));
      if (idx !== undefined) return row[idx];
    }
    return undefined;
  };

  const records: ParsedHrPersonnelRecord[] = [];
  const rejectedRows: RejectedHrPersonnelRow[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowNumber = r + 1;

    const firstName = normalizePersianText(getCell(row, "نام") ?? "");
    const lastName = normalizePersianText(
      getCell(row, "نام خانوادگی", "نام خانوادگي") ?? ""
    );
    const fullName = `${firstName} ${lastName}`.trim();
    const personnelCode = stripDecimalZero(
      getCell(row, "شماره پرسنلی", "شماره پرسنلي", "کد پرسنلی")
    );
    const employmentStatus =
      cleanOptionalText(getCell(row, "وضعیت اشتغال", "وضعيت اشتغال")) ?? "شاغل";

    const rawNcDigits = stripDecimalZero(
      getCell(row, "کد ملی", "کد ملي")
    ).replace(/\D/g, "");
    const paddedNc =
      rawNcDigits && rawNcDigits !== "0"
        ? rawNcDigits.padStart(10, "0")
        : rawNcDigits;
    const ncValidation = validateIranianNationalCode(paddedNc);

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

    const warnings: string[] = [];
    if (rawNcDigits.length < 10 && rawNcDigits.length > 0) {
      warnings.push("صفرهای ابتدایی کد ملی بازیابی شد");
    }

    const rawGender = stripDecimalZero(getCell(row, "جنسیت", "جنسيت"));
    const gender: "مرد" | "زن" | null =
      rawGender === "1" ? "مرد" : rawGender === "2" ? "زن" : null;

    const rawBirth = stripDecimalZero(
      getCell(row, "تاریخ تولد", "تاريخ تولد")
    ).replace(/\D/g, "");
    let birthDate: Date | null = null;
    if (/^\d{8}$/.test(rawBirth)) {
      try {
        birthDate = parseJalaliDate(rawBirth);
      } catch {
        warnings.push("تاریخ تولد نامعتبر است");
      }
    }

    const { phone, mobile } = resolveContacts(
      getCell(row, "شماره تلفن"),
      getCell(row, "شماره موبایل"),
      warnings
    );

    const occupationalCategory = cleanOptionalText(getCell(row, "رسته"));
    const primaryJobFamily = cleanOptionalText(
      getCell(row, "رشته شغلی اصلی", "رشته شغلي اصلي")
    );
    const teachingJobFamily = cleanOptionalText(
      getCell(row, "رشته شغلی آموزشی", "رشته شغلي آموزشي")
    );
    const primaryPostTitle = cleanOptionalText(
      getCell(row, "پست اصلی", "پست اصلي")
    );
    const educationalPostTitle = cleanOptionalText(
      getCell(row, "پست آموزشی", "پست آموزشي")
    );
    const currentStatus = cleanOptionalText(
      getCell(row, "وضعیت جاری", "وضعيت جاري")
    );
    const employmentState = cleanOptionalText(
      getCell(row, "حالت اشتغال")
    );
    const payrollStatus = cleanOptionalText(
      getCell(row, "وضعیت حقوق بگیری", "وضعيت حقوق بگيري")
    );
    const rawTeachingDiscipline = cleanOptionalText(
      getCell(row, "رشته تدریس", "رشته تدريس")
    );
    const rawOrgUnitName = cleanOptionalText(
      getCell(row, "واحد سازمانی", "واحد سازماني")
    );

    if (employmentState?.startsWith("9")) {
      warnings.push("انتقال موقت به سایر واحدها");
    }
    if (currentStatus === "دانشجو متعهد خدمت") {
      warnings.push("دانشجو متعهد خدمت");
    }

    const employeeNumberRaw = stripDecimalZero(getCell(row, "شماره مستخدم"));
    const employeeNumber =
      employeeNumberRaw && !/^(0|1+)$/.test(employeeNumberRaw)
        ? employeeNumberRaw
        : null;

    const veteranType = cleanOptionalText(
      getCell(row, "ایثارگری", "ايثارگري")
    );
    const veteranRelation = cleanOptionalText(
      getCell(row, "نسبت با ایثارگر", "نسبت با ايثارگر")
    );
    const veteranPercent = parseOptionalInt(
      getCell(row, "درصد ایثارگری", "درصد ايثارگري")
    );
    const combatMonths = parseOptionalInt(
      getCell(row, "مدت رزمندگی", "مدت رزمندگي")
    );
    const captivityMonths = parseOptionalInt(getCell(row, "مدت اسارت"));
    const district = cleanOptionalText(getCell(row, "منطقه"));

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
      fatherName: cleanOptionalText(getCell(row, "نام پدر")),
      gender,
      staffCategory: inferStaffCategory(
        primaryPostTitle,
        teachingJobFamily,
        rawOrgUnitName
      ),
      employmentType: cleanOptionalText(
        getCell(row, "کد نوع استخدام", "کد نوع استخدام ")
      ),
      employmentStatus,
      currentStatus,
      employmentState,
      payrollStatus,
      mobile,
      phone,
      birthDate,
      serviceYears: parseOptionalInt(
        getCell(row, "سابقه سال بازنشستگی", "سابقه سال بازنشستگي")
      ),
      serviceMonths: parseOptionalInt(
        getCell(row, "سابقه ماه بازنشستگی", "سابقه ماه بازنشستگي")
      ),
      serviceDays: parseOptionalInt(
        getCell(row, "سابقه روز بازنشستگی", "سابقه روز بازنشستگي")
      ),
      degree: cleanOptionalText(
        getCell(row, "مدرک تحصیلی", "مدرک تحصيلي")
      ),
      studyField: cleanOptionalText(
        getCell(row, "رشته تحصیلی", "رشته تحصيلي")
      ),
      occupationalCategory,
      primaryJobFamily,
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
