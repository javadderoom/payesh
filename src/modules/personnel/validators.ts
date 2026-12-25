import { z } from "zod";
import {
  ASSIGNMENT_STATUSES,
  ROLE_TYPES as PERSONNEL_ROLE_TYPES,
  STAFF_CATEGORIES,
} from "@/core/domain-constants";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";

export { PERSONNEL_ROLE_TYPES, STAFF_CATEGORIES, ASSIGNMENT_STATUSES };

const optionalNormalizedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .transform((v) => {
      const cleaned = normalizePersianText(v);
      return cleaned.length > 0 ? cleaned : null;
    })
    .optional()
    .nullable();

const optionalNormalizedPhone = z
  .string()
  .trim()
  .max(32)
  .transform((v) => {
    const cleaned = normalizeDigits(v).replace(/[\s\-()]/g, "");
    return cleaned.length > 0 ? cleaned : null;
  })
  .optional()
  .nullable();

export const createPersonnelSchema = z.object({
  nationalCode: z
    .string()
    .trim()
    .min(1, "کد ملی الزامی است.")
    .transform((v) => normalizeDigits(v).replace(/\.0+$/, "")),
  personnelCode: z
    .string()
    .trim()
    .max(32)
    .transform((v) => {
      const cleaned = normalizeDigits(v).replace(/\.0+$/, "").trim();
      return cleaned.length > 0 ? cleaned : null;
    })
    .optional()
    .nullable(),
  firstName: z
    .string()
    .trim()
    .min(2, "نام باید حداقل ۲ کاراکتر باشد.")
    .max(100)
    .transform(normalizePersianText),
  lastName: z
    .string()
    .trim()
    .min(2, "نام خانوادگی باید حداقل ۲ کاراکتر باشد.")
    .max(120)
    .transform(normalizePersianText),
  fatherName: optionalNormalizedText(100),
  gender: optionalNormalizedText(16),
  staffCategory: z.enum(STAFF_CATEGORIES).optional().default("school_staff"),
  employmentType: optionalNormalizedText(64),
  employmentStatus: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform(normalizePersianText)
    .optional()
    .default("شاغل"),
  currentStatus: optionalNormalizedText(64),
  employmentState: optionalNormalizedText(64),
  payrollStatus: optionalNormalizedText(64),
  mobile: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable(),
  phone: optionalNormalizedPhone,
  email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      { message: "نشانی ایمیل معتبر نیست." }
    )
    .transform((v) => (v.length > 0 ? v.toLowerCase() : null))
    .optional()
    .nullable(),
  postalCode: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v).replace(/\D/g, ""))
    .refine((v) => v === "" || /^\d{10}$/.test(v), {
      message: "کد پستی باید دقیقاً ۱۰ رقم باشد.",
    })
    .transform((v) => (v.length > 0 ? v : null))
    .optional()
    .nullable(),
  address: optionalNormalizedText(1000),
  birthDate: z.coerce.date().optional().nullable(),
  hireDate: z.coerce.date().optional().nullable(),
  retirementDate: z.coerce.date().optional().nullable(),
  destinationOrgUnit: optionalNormalizedText(200),
  serviceYears: z.coerce.number().int().min(0).max(60).optional().nullable(),
  serviceMonths: z.coerce.number().int().min(0).max(11).optional().nullable(),
  serviceDays: z.coerce.number().int().min(0).max(31).optional().nullable(),
  degree: optionalNormalizedText(64),
  studyField: optionalNormalizedText(160),
  occupationalCategory: optionalNormalizedText(64),
  primaryJobFamily: optionalNormalizedText(120),
  currentJobFamily: optionalNormalizedText(120),
  teachingJobFamily: optionalNormalizedText(120),
  primaryPostTitle: optionalNormalizedText(160),
  educationalPostTitle: optionalNormalizedText(160),
  primaryPositionId: z
    .string()
    .uuid("شناسه سمت پایه نامعتبر است.")
    .optional()
    .nullable(),
  primaryDisciplineId: z
    .string()
    .uuid("شناسه رشته تدریس اصلی نامعتبر است.")
    .optional()
    .nullable(),
  currentDisciplineId: z
    .string()
    .uuid("شناسه رشته تدریس فعلی نامعتبر است.")
    .optional()
    .nullable(),
  defaultObligatedHours: z.coerce
    .number()
    .min(0, "ساعات موظفی پایه نمی‌تواند منفی باشد.")
    .max(60)
    .optional()
    .nullable(),
  qualifiedRoles: z.array(z.enum(PERSONNEL_ROLE_TYPES)).optional().default([]),
  qualifiedDisciplineIds: z
    .array(z.string().uuid("شناسه رشته تخصصی نامعتبر است."))
    .optional()
    .default([]),
  extraData: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const updatePersonnelSchema = createPersonnelSchema
  .omit({ qualifiedRoles: true, qualifiedDisciplineIds: true })
  .partial()
  .extend({
    qualifiedRoles: z.array(z.enum(PERSONNEL_ROLE_TYPES)).optional(),
    qualifiedDisciplineIds: z
      .array(z.string().uuid("شناسه رشته تخصصی نامعتبر است."))
      .optional(),
  });

export const upsertYearlyProfileSchema = z.object({
  academicYearId: z.string().uuid("شناسه سال تحصیلی نامعتبر است."),
  personnelId: z.string().uuid("شناسه پرسنل نامعتبر است."),
  obligatedHoursTarget: z.coerce
    .number()
    .min(0, "ساعات موظفی سالانه نمی‌تواند منفی باشد.")
    .max(60),
  reductionReason: optionalNormalizedText(160),
  notes: optionalNormalizedText(1000),
});

export const createAssignmentSchema = z.object({
  academicYearId: z.string().uuid("شناسه سال تحصیلی نامعتبر است."),
  personnelId: z.string().uuid("شناسه پرسنل نامعتبر است."),
  orgUnitId: z.string().uuid("شناسه واحد سازمانی نامعتبر است."),
  roleType: z.enum(PERSONNEL_ROLE_TYPES).optional(),
  positionId: z.string().uuid("شناسه سمت نامعتبر است.").optional().nullable(),
  teachingDisciplineId: z
    .string()
    .uuid("شناسه رشته تدریس نامعتبر است.")
    .optional()
    .nullable(),
  decreeNumber: optionalNormalizedText(64),
  obligatedHours: z.coerce
    .number()
    .min(0, "ساعات موظف نمی‌تواند منفی باشد.")
    .max(80)
    .optional()
    .default(0),
  nonObligatedHours: z.coerce
    .number()
    .min(0, "ساعات غیرموظف نمی‌تواند منفی باشد.")
    .max(80)
    .optional()
    .default(0),
  status: z.enum(ASSIGNMENT_STATUSES).optional().default("active"),
  startDate: z.coerce.date().optional().nullable(),
  endDate: z.coerce.date().optional().nullable(),
  notes: optionalNormalizedText(1000),
  extraData: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const updateAssignmentSchema = createAssignmentSchema
  .omit({ academicYearId: true, personnelId: true })
  .partial();
