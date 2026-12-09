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

export const STAFF_CATEGORIES = ["school_staff", "admin_staff", "both"] as const;

export const ASSIGNMENT_STATUSES = ["active", "transferred", "ended"] as const;
