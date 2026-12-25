import { z } from "zod";
import { ROLE_TYPES } from "@/core/domain-constants";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";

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
  externalKey: z.string().uuid("شناسه خارجی واحد نامعتبر است.").optional().nullable(),
  dependencyParentKey: z.string().uuid("شناسه مدرسه مادر نامعتبر است.").optional().nullable(),
  parentSchoolId: z.string().uuid("مدرسه مادر نامعتبر است.").optional().nullable(),
  unitCode: z
    .string()
    .trim()
    .max(32)
    .transform((v) => normalizeDigits(v).toUpperCase())
    .optional(),
  parentUnitCode: z
    .string()
    .trim()
    .max(32)
    .transform((v) => normalizeDigits(v).toUpperCase())
    .optional()
    .nullable(),
  name: z
    .string()
    .trim()
    .min(2, "نام واحد سازمانی باید حداقل ۲ کاراکتر باشد.")
    .max(200)
    .transform(normalizePersianText),
  unitType: z.enum(["school", "admin_unit"]),
  unitSubtype: optionalNormalizedText(64),
  province: optionalNormalizedText(160),
  district: optionalNormalizedText(120),
  educationLevel: optionalNormalizedText(64),
  modality: optionalNormalizedText(64),
  subModality: optionalNormalizedText(64),
  genderType: optionalNormalizedText(32),
  shiftType: optionalNormalizedText(32),
  subShiftType: optionalNormalizedText(64),
  locationType: optionalNormalizedText(32),
  annexStatus: optionalNormalizedText(64),
  governanceType: optionalNormalizedText(64),
  schoolGrade: z.coerce.number().int().min(0).max(10).optional().nullable(),
  complexType: optionalNormalizedText(64),
  activityStatus: optionalNormalizedText(32),
  isActive: z.boolean().optional().default(true),
  isPoolUnit: z.boolean().nullable().optional(),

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
  classroomCount: nonNegativeInt,
  computerRoomCount: nonNegativeInt,
  isShahed: z.boolean().optional(),
  isQuranic: z.boolean().optional(),
});

export const updateOrgUnitSchema = createOrgUnitSchema
  .omit({ unitType: true })
  .partial()
  .extend({
    unitType: z.enum(["school", "admin_unit"]).optional(),
  });

export const upsertStaffingNeedSchema = z.object({
  externalKey: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .nullable(),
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
