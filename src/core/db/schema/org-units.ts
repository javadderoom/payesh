import { sql } from "drizzle-orm";
import {
  boolean,
  type AnyPgColumn,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { academicYears, positionCatalog, teachingDisciplines } from "./catalogs";
import { roleTypeEnum, unitTypeEnum } from "./enums";
import type { SourceMeta } from "./shared";

export const orgUnits = pgTable(
  "org_units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    externalKey: uuid("external_key"),
    dependencyParentKey: uuid("dependency_parent_key"),
    parentSchoolId: uuid("parent_school_id").references(
      (): AnyPgColumn => orgUnits.id,
      { onDelete: "set null" }
    ),
    unitCode: varchar("unit_code", { length: 32 }).notNull(),
    parentUnitCode: varchar("parent_unit_code", { length: 32 }),
    name: varchar("name", { length: 200 }).notNull(),
    unitType: unitTypeEnum("unit_type").notNull(),
    unitSubtype: varchar("unit_subtype", { length: 64 }),
    province: varchar("province", { length: 160 }),
    district: varchar("district", { length: 120 }),
    educationLevel: varchar("education_level", { length: 64 }),
    modality: varchar("modality", { length: 64 }),
    subModality: varchar("sub_modality", { length: 64 }),
    genderType: varchar("gender_type", { length: 32 }),
    shiftType: varchar("shift_type", { length: 32 }),
    subShiftType: varchar("sub_shift_type", { length: 64 }),
    locationType: varchar("location_type", { length: 32 }),
    annexStatus: varchar("annex_status", { length: 64 }),
    governanceType: varchar("governance_type", { length: 64 }),
    schoolGrade: integer("school_grade"),
    complexType: varchar("complex_type", { length: 64 }),
    activityStatus: varchar("activity_status", { length: 32 }),
    isActive: boolean("is_active").notNull().default(true),
    /** Three-state pool flag: true=manual pool, false=never pool, null=auto-detect. */
    isPoolUnit: boolean("is_pool_unit"),

    postalCode: varchar("postal_code", { length: 10 }),
    phone: varchar("phone", { length: 32 }),
    address: text("address"),

    studentCountTotal: integer("student_count_total").notNull().default(0),
    studentCount: integer("student_count").notNull().default(0),
    dormStudentCount: integer("dorm_student_count").notNull().default(0),
    inclusiveStudentCount: integer("inclusive_student_count").notNull().default(0),
    labCount: integer("lab_count").notNull().default(0),
    workshopCount: integer("workshop_count").notNull().default(0),
    siteComputerCount: integer("site_computer_count").notNull().default(0),
    kitchenCount: integer("kitchen_count").notNull().default(0),
    diningHallCount: integer("dining_hall_count").notNull().default(0),
    janitorRoomCount: integer("janitor_room_count").notNull().default(0),
    classroomCount: integer("classroom_count").notNull().default(0),
    computerRoomCount: integer("computer_room_count").notNull().default(0),
    isShahed: boolean("is_shahed").notNull().default(false),
    isQuranic: boolean("is_quranic").notNull().default(false),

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
    uniqueIndex("org_units_unit_code_active_uq")
      .on(table.unitCode)
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex("org_units_external_key_active_uq")
      .on(table.externalKey)
      .where(sql`${table.deletedAt} IS NULL AND ${table.externalKey} IS NOT NULL`),
    index("org_units_unit_type_active_idx")
      .on(table.unitType)
      .where(sql`${table.deletedAt} IS NULL`),
    index("org_units_education_level_active_idx")
      .on(table.educationLevel)
      .where(sql`${table.deletedAt} IS NULL`),
    index("org_units_name_active_idx")
      .on(table.name)
      .where(sql`${table.deletedAt} IS NULL`),
    index("org_units_parent_school_active_idx")
      .on(table.parentSchoolId)
      .where(sql`${table.deletedAt} IS NULL AND ${table.parentSchoolId} IS NOT NULL`),
  ]
);

export const unitStaffingNeeds = pgTable(
  "unit_staffing_needs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    externalKey: varchar("external_key", { length: 64 }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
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
    requiredHours: numeric("required_hours", {
      precision: 6,
      scale: 2,
    }).notNull(),
    requiredHeadcount: integer("required_headcount"),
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
    uniqueIndex("unit_staffing_needs_active_uq")
      .on(
        table.academicYearId,
        table.orgUnitId,
        table.roleType,
        sql`COALESCE(${table.positionId}, '00000000-0000-0000-0000-000000000000')`,
        sql`COALESCE(${table.teachingDisciplineId}, '00000000-0000-0000-0000-000000000000')`
      )
      .where(sql`${table.deletedAt} IS NULL AND ${table.externalKey} IS NULL`),
    uniqueIndex("unit_staffing_needs_external_key_active_uq")
      .on(table.academicYearId, table.externalKey)
      .where(sql`${table.deletedAt} IS NULL AND ${table.externalKey} IS NOT NULL`),
    index("unit_staffing_needs_org_unit_idx").on(table.orgUnitId),
    index("unit_staffing_needs_discipline_idx").on(table.teachingDisciplineId),
    index("unit_staffing_needs_balance_idx").on(
      table.academicYearId,
      table.orgUnitId,
      table.roleType,
      table.disciplineKey
    ),
  ]
);
