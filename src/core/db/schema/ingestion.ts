import {
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { ingestionModeEnum, ingestionSourceEnum } from "./enums";

export const ingestionRuns = pgTable(
  "ingestion_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceType: ingestionSourceEnum("source_type").notNull(),
    mode: ingestionModeEnum("mode").notNull().default("partial"),
    targetEntity: varchar("target_entity", { length: 64 }).notNull(),
    filename: varchar("filename", { length: 255 }),
    insertedCount: integer("inserted_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    summary: jsonb("summary").$type<Record<string, unknown>>(),
    executedBy: uuid("executed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ingestion_runs_created_at_idx").on(table.createdAt)]
);
