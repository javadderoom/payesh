DROP INDEX "unit_staffing_needs_active_uq";--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "external_key" uuid;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "parent_unit_code" varchar(32);--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "unit_subtype" varchar(64);--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "modality" varchar(64);--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "sub_shift_type" varchar(64);--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD COLUMN "external_key" varchar(64);--> statement-breakpoint
CREATE UNIQUE INDEX "org_units_external_key_active_uq" ON "org_units" USING btree ("external_key") WHERE "org_units"."deleted_at" IS NULL AND "org_units"."external_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_staffing_needs_external_key_active_uq" ON "unit_staffing_needs" USING btree ("academic_year_id","external_key") WHERE "unit_staffing_needs"."deleted_at" IS NULL AND "unit_staffing_needs"."external_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_staffing_needs_active_uq" ON "unit_staffing_needs" USING btree ("academic_year_id","org_unit_id","role_type",COALESCE("position_id", '00000000-0000-0000-0000-000000000000'),COALESCE("teaching_discipline_id", '00000000-0000-0000-0000-000000000000')) WHERE "unit_staffing_needs"."deleted_at" IS NULL AND "unit_staffing_needs"."external_key" IS NULL;