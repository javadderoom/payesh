import { z } from "zod";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";

const ROLE_TYPES = [
  "principal",
  "vice_principal",
  "teacher",
  "counselor",
  "parvareshi_trainer",
  "admin_staff",
  "other",
] as const;

const optionalNormalizedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .transform(normalizePersianText)
    .optional()
    .nullable();

const nonNegativeInt = z.coerce.number().int().min(0).max(100000).optional();

export const createOrgUnitSchema = z.object({
  unitCode: z
    .string()
    .trim()
    .max(32)
    .transform((v) => normalizeDigits(v).toUpperCase())
    .optional(),
  name: z
    .string()
    .trim()
    .min(2, "نام واحد سازمانی باید حداقل ۲ کاراکتر باشد.")
    .max(200)
    .transform(normalizePersianText),
  unitType: z.enum(["school", "admin_unit"]),
  province: optionalNormalizedText(160),
  district: optionalNormalizedText(120),
  educationLevel: optionalNormalizedText(64),
  genderType: optionalNormalizedText(32),
  shiftType: optionalNormalizedText(32),
  locationType: optionalNormalizedText(32),
  annexStatus: optionalNormalizedText(64),
  governanceType: optionalNormalizedText(64),
  schoolGrade: z.coerce.number().int().min(0).max(10).optional().nullable(),
  complexType: optionalNormalizedText(64),
  activityStatus: optionalNormalizedText(32),
  isActive: z.boolean().optional().default(true),

  postalCode: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v).replace(/\D/g, ""))
    .refine((v) => v === "" || /^\d{10}$/.test(v), {
      message: "کد پستی باید دقیقاً ۱۰ رقم باشد.",
    })
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .max(32)
    .transform((v) => normalizeDigits(v).replace(/[\s\-()]/g, ""))
    .optional()
    .nullable(),
  address: optionalNormalizedText(1000),

  studentCountTotal: nonNegativeInt,
  studentCount: nonNegativeInt,
  dormStudentCount: nonNegativeInt,
  inclusiveStudentCount: nonNegativeInt,
  labCount: nonNegativeInt,
  workshopCount: nonNegativeInt,
  siteComputerCount: nonNegativeInt,
  kitchenCount: nonNegativeInt,
  diningHallCount: nonNegativeInt,
  janitorRoomCount: nonNegativeInt,
});

export const updateOrgUnitSchema = createOrgUnitSchema
  .omit({ unitType: true })
  .partial()
  .extend({
    unitType: z.enum(["school", "admin_unit"]).optional(),
  });

export const upsertStaffingNeedSchema = z.object({
  academicYearId: z.string().uuid("شناسه سال تحصیلی نامعتبر است."),
  orgUnitId: z.string().uuid("شناسه واحد سازمانی نامعتبر است."),
  roleType: z.enum(ROLE_TYPES).optional(),
  positionId: z.string().uuid("شناسه سمت نامعتبر است.").optional().nullable(),
  teachingDisciplineId: z
    .string()
    .uuid("شناسه رشته تدریس نامعتبر است.")
    .optional()
    .nullable(),
  requiredHours: z.coerce
    .number()
    .min(0, "ساعت مورد نیاز نمی‌تواند منفی باشد.")
    .max(2000),
  requiredHeadcount: z.coerce
    .number()
    .int()
    .min(0)
    .max(500)
    .optional()
    .nullable(),
  notes: optionalNormalizedText(1000),
});
