import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { academicYears } from "./catalogs";
import type { SourceMeta } from "./shared";

export const HR_INDEX_UNITS = ["person", "hour"] as const;
export type HrIndexUnit = (typeof HR_INDEX_UNITS)[number];

export const HR_INDEX_QUOTA_SCOPES = [
  "all",
  "non_public",
  "non_obligated",
] as const;
export type HrIndexQuotaScope = (typeof HR_INDEX_QUOTA_SCOPES)[number];

export const hrIndexUnitEnum = pgEnum("hr_index_unit", [...HR_INDEX_UNITS]);

/** District-level HR quota / index rows (e.g., hrm.medu.ir bkfHumanResourceIndex). */
export const hrIndexes = pgTable(
  "hr_indexes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    rowNumber: integer("row_number"),
    districtCode: varchar("district_code", { length: 32 }),
    districtName: varchar("district_name", { length: 120 }),
    title: varchar("title", { length: 240 }).notNull(),
    unit: hrIndexUnitEnum("unit").notNull().default("person"),
    allocatedValue: numeric("allocated_value", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    usedValue: numeric("used_value", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    changeRequestValue: numeric("change_request_value", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    linkedPositionIds: uuid("linked_position_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    linkedRoleTypes: text("linked_role_types")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    effectiveRatio: numeric("effective_ratio", { precision: 5, scale: 2 })
      .notNull()
      .default("80.00"),
    quotaScope: varchar("quota_scope", { length: 24 })
      .$type<HrIndexQuotaScope>()
      .notNull()
      .default("all"),
    notes: text("notes"),
    sourceMeta: jsonb("source_meta").$type<SourceMeta>(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedBy: uuid("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("hr_indexes_year_district_title_active_uq")
      .on(
        table.academicYearId,
        sql`COALESCE(${table.districtCode}, '')`,
        table.title
      )
      .where(sql`${table.deletedAt} IS NULL`),
    index("hr_indexes_year_active_idx")
      .on(table.academicYearId)
      .where(sql`${table.deletedAt} IS NULL`),
  ]
);
