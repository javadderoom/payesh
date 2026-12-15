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

export const ASSIGNMENT_STATUSES = ["active", "transferred", "ended"] as const;
