DROP INDEX "assignments_year_unit_idx";--> statement-breakpoint
DROP INDEX "assignments_year_personnel_idx";--> statement-breakpoint
DROP INDEX "assignments_discipline_idx";--> statement-breakpoint
DROP INDEX "personnel_name_idx";--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "current_status" varchar(64);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "employment_state" varchar(64);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "payroll_status" varchar(64);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "phone" varchar(32);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "birth_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "service_years" integer;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "service_months" integer;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "service_days" integer;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "occupational_category" varchar(64);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "primary_job_family" varchar(120);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "current_job_family" varchar(120);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "teaching_job_family" varchar(120);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "primary_post_title" varchar(160);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "educational_post_title" varchar(160);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "primary_discipline_id" uuid;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "current_discipline_id" uuid;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_primary_discipline_id_teaching_disciplines_id_fk" FOREIGN KEY ("primary_discipline_id") REFERENCES "public"."teaching_disciplines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_current_discipline_id_teaching_disciplines_id_fk" FOREIGN KEY ("current_discipline_id") REFERENCES "public"."teaching_disciplines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignments_year_unit_active_idx" ON "assignments" USING btree ("academic_year_id","org_unit_id") WHERE "assignments"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "assignments_year_personnel_active_idx" ON "assignments" USING btree ("academic_year_id","personnel_id") WHERE "assignments"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "assignments_discipline_active_idx" ON "assignments" USING btree ("teaching_discipline_id") WHERE "assignments"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "personnel_name_active_idx" ON "personnel" USING btree ("last_name","first_name") WHERE "personnel"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "personnel_primary_discipline_active_idx" ON "personnel" USING btree ("primary_discipline_id") WHERE "personnel"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "personnel_current_discipline_active_idx" ON "personnel" USING btree ("current_discipline_id") WHERE "personnel"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "personnel_employment_state_active_idx" ON "personnel" USING btree ("employment_state") WHERE "personnel"."deleted_at" IS NULL;