DO $$ BEGIN
  CREATE TYPE "public"."hr_index_unit" AS ENUM('person', 'hour');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hr_indexes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"row_number" integer,
	"district_code" varchar(32),
	"district_name" varchar(120),
	"title" varchar(240) NOT NULL,
	"unit" "hr_index_unit" DEFAULT 'person' NOT NULL,
	"allocated_value" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"used_value" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"change_request_value" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"notes" text,
	"source_meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes" ADD CONSTRAINT "hr_indexes_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes" ADD CONSTRAINT "hr_indexes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes" ADD CONSTRAINT "hr_indexes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes" ADD CONSTRAINT "hr_indexes_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hr_indexes_year_district_title_active_uq" ON "hr_indexes" USING btree ("academic_year_id",COALESCE("district_code", ''),"title") WHERE "hr_indexes"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hr_indexes_year_active_idx" ON "hr_indexes" USING btree ("academic_year_id") WHERE "hr_indexes"."deleted_at" IS NULL;
