import { pgEnum } from "drizzle-orm/pg-core";
import {
  ASSIGNMENT_STATUSES,
  ROLE_TYPES,
  STAFF_CATEGORIES,
} from "@/core/domain-constants";

export const unitTypeEnum = pgEnum("unit_type", ["school", "admin_unit"]);

export const staffCategoryEnum = pgEnum("staff_category", [
  ...STAFF_CATEGORIES,
]);

export const roleTypeEnum = pgEnum("role_type", [...ROLE_TYPES]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  ...ASSIGNMENT_STATUSES,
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
