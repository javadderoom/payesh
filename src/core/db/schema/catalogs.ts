import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { roleTypeEnum } from "./enums";

export const academicYears = pgTable(
  "academic_years",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 16 }).notNull().unique(),
    title: varchar("title", { length: 64 }).notNull(),
    isCurrent: boolean("is_current").notNull().default(false),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("academic_years_single_current_uq")
      .on(table.isCurrent)
      .where(sql`${table.isCurrent} = true`),
  ]
);

export const teachingDisciplines = pgTable(
  "teaching_disciplines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("teaching_disciplines_aliases_gin").using("gin", table.aliases),
  ]
);

export const positionCatalog = pgTable("position_catalog", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  title: varchar("title", { length: 120 }).notNull(),
  roleType: roleTypeEnum("role_type").notNull(),
  defaultObligatedHours: numeric("default_obligated_hours", {
    precision: 5,
    scale: 2,
  }).notNull(),
  requiresDiscipline: boolean("requires_discipline").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    category: varchar("category", { length: 64 }).notNull(),
    code: varchar("code", { length: 120 }).notNull(),
    label: varchar("label", { length: 160 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_items_category_code_uq").on(table.category, table.code),
    index("catalog_items_category_active_idx").on(
      table.category,
      table.isActive,
      table.sortOrder
    ),
  ]
);
