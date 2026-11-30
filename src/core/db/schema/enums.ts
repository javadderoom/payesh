import { pgEnum } from "drizzle-orm/pg-core";

export const unitTypeEnum = pgEnum("unit_type", ["school", "admin_unit"]);

export const staffCategoryEnum = pgEnum("staff_category", [
  "school_staff",
  "admin_staff",
  "both",
]);

export const roleTypeEnum = pgEnum("role_type", [
  "principal",
  "vice_principal",
  "teacher",
  "counselor",
  "parvareshi_trainer",
  "admin_staff",
  "other",
]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  "active",
  "transferred",
  "ended",
]);

export const ingestionSourceEnum = pgEnum("ingestion_source", [
  "manual",
  "excel_upload",
  "automated_connector",
]);

export const ingestionModeEnum = pgEnum("ingestion_mode", [
  "partial",
  "full_snapshot",
]);
