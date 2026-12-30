import { z } from "zod";
import { ROLE_TYPES } from "@/core/domain-constants";
import {
  HR_INDEX_QUOTA_SCOPES,
  HR_INDEX_UNITS,
  type HrIndexUnit,
} from "@/core/db/schema/hr-indexes";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";

const nonNegativeNumeric = z
  .unknown()
  .transform((raw, ctx) => {
    if (raw === undefined || raw === null || raw === "") return 0;
    const str = normalizeDigits(String(raw)).replace(/,/g, "").replace(/٬/g, "").trim();
    if (!str) return 0;
    const num = Number(str);
    if (!Number.isFinite(num) || num < 0 || num > 9_999_999) {
      ctx.addIssue({
        code: "custom",
        message: "مقدار باید عددی معتبر و غیرمنفی باشد.",
      });
      return z.NEVER;
    }
    return Math.round(num * 100) / 100;
  });

const optionalPositiveInt = z
  .unknown()
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined) return undefined;
    if (raw === null || raw === "") return null;
    const str = normalizeDigits(String(raw)).trim();
    if (!str) return null;
    const num = Number(str);
    if (!Number.isInteger(num) || num < 1 || num > 9999) {
      ctx.addIssue({
        code: "custom",
        message: "شماره ردیف باید عدد صحیح مثبت باشد.",
      });
      return z.NEVER;
    }
    return num;
  });

const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const cleaned = normalizePersianText(val);
      return cleaned.length > 0 ? cleaned.slice(0, max) : null;
    });

export function inferHrIndexUnitFromTitle(title: string): HrIndexUnit {
  const normalized = normalizePersianText(title);
  if (normalized.includes("(ساعت)") || normalized.includes("ساعت)")) {
    return "hour";
  }
  return "person";
}

const optionalRatio = z
  .unknown()
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined) return undefined;
    if (raw === null || raw === "") return 80;
    const str = normalizeDigits(String(raw)).trim();
    if (!str) return 80;
    const num = Number(str);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      ctx.addIssue({
        code: "custom",
        message: "درصد مجوز مؤثر باید بین ۰ تا ۱۰۰ باشد.",
      });
      return z.NEVER;
    }
    return Math.round(num * 100) / 100;
  });

export const hrIndexInputSchema = z.object({
  academicYearId: z.string().uuid("شناسه سال تحصیلی نامعتبر است."),
  rowNumber: optionalPositiveInt,
  districtCode: optionalText(32),
  districtName: optionalText(120),
  title: z
    .string()
    .transform((v) => normalizePersianText(v))
    .pipe(
      z
        .string()
        .min(2, "عنوان شاخص باید حداقل ۲ کاراکتر باشد.")
        .max(240, "عنوان شاخص حداکثر ۲۴۰ کاراکتر می‌تواند باشد.")
    ),
  unit: z.enum(HR_INDEX_UNITS).optional(),
  allocatedValue: nonNegativeNumeric,
  usedValue: nonNegativeNumeric,
  changeRequestValue: nonNegativeNumeric,
  linkedPositionIds: z.array(z.string().uuid()).optional(),
  linkedRoleTypes: z.array(z.enum(ROLE_TYPES)).optional(),
  effectiveRatio: optionalRatio,
  quotaScope: z.enum(HR_INDEX_QUOTA_SCOPES).optional(),
  notes: optionalText(1000),
});

export type HrIndexInput = z.input<typeof hrIndexInputSchema>;
export type HrIndexParsedInput = z.output<typeof hrIndexInputSchema>;

export const hrIndexUpdateSchema = hrIndexInputSchema.omit({
  academicYearId: true,
});

export type HrIndexUpdateInput = z.input<typeof hrIndexUpdateSchema>;

export const hrIndexImportRowSchema = z.object({
  rowNumber: optionalPositiveInt,
  districtCode: optionalText(32),
  districtName: optionalText(120),
  title: z
    .string()
    .transform((v) => normalizePersianText(v))
    .pipe(z.string().min(2).max(240)),
  unit: z.enum(HR_INDEX_UNITS).optional(),
  allocatedValue: nonNegativeNumeric,
  usedValue: nonNegativeNumeric,
  changeRequestValue: nonNegativeNumeric,
  notes: optionalText(1000),
});

export type HrIndexImportRow = z.output<typeof hrIndexImportRowSchema>;
