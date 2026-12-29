/** Domain constants shared by database enums, validators, and services. */

export const ROLE_TYPES = [
  "principal",
  "vice_principal",
  "teacher",
  "counselor",
  "parvareshi_trainer",
  "admin_staff",
  "other",
] as const;

export type RoleType = (typeof ROLE_TYPES)[number];

/** Persian titles of the role types, shared by every selector and table. */
export const ROLE_TYPE_LABELS: Record<string, string> = {
  principal: "مدیر",
  vice_principal: "معاون",
  teacher: "دبیر / آموزگار",
  counselor: "مشاور",
  parvareshi_trainer: "مربی پرورشی",
  admin_staff: "کارمند اداری",
  other: "سایر",
};

export const STAFF_CATEGORIES = ["school_staff", "admin_staff", "both"] as const;

export const ASSIGNMENT_STATUSES = [
  "active",
  "draft",
  "transferred",
  "ended",
] as const;

export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

/** Persian titles for assignment statuses, shared by badges, dialogs, and workbenches. */
export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  active: "فعال",
  draft: "پیش‌نویس",
  transferred: "منتقل‌شده",
  ended: "پایان‌یافته",
};

/** Base weekly obligated hours used when neither yearly profile nor personnel default is set. */
export const DEFAULT_BASE_OBLIGATED_HOURS = 24;

/** Reduced weekly obligated hours for teaching staff meeting the service-year threshold. */
export const REDUCED_BASE_OBLIGATED_HOURS = 20;

/** Service-year threshold where teaching obligated hours drop from 24 to 20. */
export const REDUCED_HOURS_SERVICE_YEARS_THRESHOLD = 20;

/** Role types excluded from the 20-hour service-year teaching reduction rule. */
export const EXECUTIVE_NON_TEACHING_ROLE_TYPES: readonly RoleType[] = [
  "principal",
  "vice_principal",
  "admin_staff",
];
