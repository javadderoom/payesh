import { sql } from "drizzle-orm";
import {
  index,
  integer,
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
import { orgUnits } from "./org-units";
import type { SourceMeta } from "./shared";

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
    currentStatus: varchar("current_status", { length: 64 }),
    employmentState: varchar("employment_state", { length: 64 }),
    payrollStatus: varchar("payroll_status", { length: 64 }),
    mobile: varchar("mobile", { length: 11 }),
    phone: varchar("phone", { length: 32 }),
    email: varchar("email", { length: 160 }),
    postalCode: varchar("postal_code", { length: 10 }),
    address: text("address"),
    birthDate: timestamp("birth_date", { withTimezone: true }),
    hireDate: timestamp("hire_date", { withTimezone: true }),
    retirementDate: timestamp("retirement_date", { withTimezone: true }),
    destinationOrgUnit: varchar("destination_org_unit", { length: 200 }),
    serviceYears: integer("service_years"),
    serviceMonths: integer("service_months"),
    serviceDays: integer("service_days"),
    degree: varchar("degree", { length: 64 }),
    studyField: varchar("study_field", { length: 160 }),
    occupationalCategory: varchar("occupational_category", { length: 64 }),
    primaryJobFamily: varchar("primary_job_family", { length: 120 }),
    currentJobFamily: varchar("current_job_family", { length: 120 }),
    teachingJobFamily: varchar("teaching_job_family", { length: 120 }),
    primaryPostTitle: varchar("primary_post_title", { length: 160 }),
    educationalPostTitle: varchar("educational_post_title", { length: 160 }),
    primaryPositionId: uuid("primary_position_id").references(
      () => positionCatalog.id,
      { onDelete: "set null" }
    ),
    primaryDisciplineId: uuid("primary_discipline_id").references(
      () => teachingDisciplines.id,
      { onDelete: "set null" }
    ),
    currentDisciplineId: uuid("current_discipline_id").references(
      () => teachingDisciplines.id,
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
    index("personnel_name_active_idx")
      .on(table.lastName, table.firstName)
      .where(sql`${table.deletedAt} IS NULL`),
    index("personnel_primary_discipline_active_idx")
      .on(table.primaryDisciplineId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("personnel_current_discipline_active_idx")
      .on(table.currentDisciplineId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("personnel_employment_state_active_idx")
      .on(table.employmentState)
      .where(sql`${table.deletedAt} IS NULL`),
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
    disciplineKey: uuid("discipline_key").generatedAlwaysAs(
      sql`COALESCE(teaching_discipline_id, '00000000-0000-0000-0000-000000000000'::uuid)`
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
    index("assignments_year_unit_active_idx")
      .on(table.academicYearId, table.orgUnitId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("assignments_year_personnel_active_idx")
      .on(table.academicYearId, table.personnelId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("assignments_discipline_active_idx")
      .on(table.teachingDisciplineId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("assignments_balance_idx").on(
      table.academicYearId,
      table.orgUnitId,
      table.roleType,
      table.disciplineKey
    ),
  ]
);
