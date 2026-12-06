DROP INDEX "org_units_unit_type_idx";--> statement-breakpoint
DROP INDEX "org_units_education_level_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "users_mobile_active_uq" ON "users" USING btree ("mobile") WHERE "users"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_years_single_current_uq" ON "academic_years" USING btree ("is_current") WHERE "academic_years"."is_current" = true;--> statement-breakpoint
CREATE INDEX "org_units_unit_type_active_idx" ON "org_units" USING btree ("unit_type") WHERE "org_units"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "org_units_education_level_active_idx" ON "org_units" USING btree ("education_level") WHERE "org_units"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "org_units_name_active_idx" ON "org_units" USING btree ("name") WHERE "org_units"."deleted_at" IS NULL;