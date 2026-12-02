import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import {
  academicYears,
  positionCatalog,
  teachingDisciplines,
} from "./catalogs";
import {
  assignmentStatusEnum,
  roleTypeEnum,
  staffCategoryEnum,
} from "./enums";
import { orgUnits, type SourceMeta } from "./org-units";

export const personnel = pgTable(
  "personnel",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    nationalCode: varchar("national_code", { length: 10 }).notNull(),
    personnelCode: varchar("personnel_code", { length: 32 }),
    firstName: varchar("first_name", { length: 100 }).notNull(),
    lastName: varchar("last_name", { length: 120 }).notNull(),
    fatherName: varchar("father_name", { length: 100 }),
    gender: varchar("gender", { length: 16 }),
    staffCategory: staffCategoryEnum("staff_category")
      .notNull()
      .default("school_staff"),
    employmentType: varchar("employment_type", { length: 64 }),
    employmentStatus: varchar("employment_status", { length: 64 })
      .notNull()
      .default("شاغل"),
    mobile: varchar("mobile", { length: 11 }),
    degree: varchar("degree", { length: 64 }),
    studyField: varchar("study_field", { length: 160 }),
    primaryPositionId: uuid("primary_position_id").references(
      () => positionCatalog.id,
      { onDelete: "set null" }
    ),
    defaultObligatedHours: numeric("default_obligated_hours", {
      precision: 5,
      scale: 2,
    }),
    qualifiedRoles: text("qualified_roles")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),

    extraData: jsonb("extra_data").$type<Record<string, unknown>>(),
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
    uniqueIndex("personnel_national_code_active_uq")
      .on(table.nationalCode)
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex("personnel_code_active_uq")
      .on(table.personnelCode)
      .where(
        sql`${table.deletedAt} IS NULL AND ${table.personnelCode} IS NOT NULL`
      ),
    index("personnel_name_idx").on(table.lastName, table.firstName),
    index("personnel_qualified_roles_gin").using("gin", table.qualifiedRoles),
  ]
);

export const personnelQualifiedDisciplines = pgTable(
  "personnel_qualified_disciplines",
  {
    personnelId: uuid("personnel_id")
      .notNull()
      .references(() => personnel.id, { onDelete: "cascade" }),
    teachingDisciplineId: uuid("teaching_discipline_id")
      .notNull()
      .references(() => teachingDisciplines.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.personnelId, table.teachingDisciplineId] }),
    index("pqd_discipline_id_idx").on(table.teachingDisciplineId),
  ]
);

export const personnelYearlyProfiles = pgTable(
  "personnel_yearly_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    personnelId: uuid("personnel_id")
      .notNull()
      .references(() => personnel.id, { onDelete: "cascade" }),
    obligatedHoursTarget: numeric("obligated_hours_target", {
      precision: 5,
      scale: 2,
    }).notNull(),
    reductionReason: varchar("reduction_reason", { length: 160 }),
    notes: text("notes"),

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
    uniqueIndex("personnel_yearly_profiles_active_uq")
      .on(table.academicYearId, table.personnelId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("personnel_yearly_profiles_personnel_idx").on(table.personnelId),
  ]
);

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    personnelId: uuid("personnel_id")
      .notNull()
      .references(() => personnel.id, { onDelete: "restrict" }),
    orgUnitId: uuid("org_unit_id")
      .notNull()
      .references(() => orgUnits.id, { onDelete: "restrict" }),
    roleType: roleTypeEnum("role_type").notNull(),
    positionId: uuid("position_id").references(() => positionCatalog.id, {
      onDelete: "restrict",
    }),
    teachingDisciplineId: uuid("teaching_discipline_id").references(
      () => teachingDisciplines.id,
      { onDelete: "restrict" }
    ),
    decreeNumber: varchar("decree_number", { length: 64 }),
    obligatedHours: numeric("obligated_hours", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    nonObligatedHours: numeric("non_obligated_hours", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    status: assignmentStatusEnum("status").notNull().default("active"),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    notes: text("notes"),
    extraData: jsonb("extra_data").$type<Record<string, unknown>>(),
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
    index("assignments_year_unit_idx").on(table.academicYearId, table.orgUnitId),
    index("assignments_year_personnel_idx").on(
      table.academicYearId,
      table.personnelId
    ),
    index("assignments_discipline_idx").on(table.teachingDisciplineId),
  ]
);
