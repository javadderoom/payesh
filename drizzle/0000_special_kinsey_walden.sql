CREATE TYPE "public"."assignment_status" AS ENUM('active', 'transferred', 'ended');--> statement-breakpoint
CREATE TYPE "public"."ingestion_mode" AS ENUM('partial', 'full_snapshot');--> statement-breakpoint
CREATE TYPE "public"."ingestion_source" AS ENUM('manual', 'excel_upload', 'automated_connector');--> statement-breakpoint
CREATE TYPE "public"."role_type" AS ENUM('principal', 'vice_principal', 'teacher', 'counselor', 'parvareshi_trainer', 'admin_staff', 'other');--> statement-breakpoint
CREATE TYPE "public"."staff_category" AS ENUM('school_staff', 'admin_staff', 'both');--> statement-breakpoint
CREATE TYPE "public"."unit_type" AS ENUM('school', 'admin_unit');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" varchar(64) NOT NULL,
	"module" varchar(64) NOT NULL,
	"entity_id" varchar(64),
	"metadata" jsonb,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" varchar(32) NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit_buckets" (
	"key" varchar(160) PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"window_expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(64) NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" text,
	"permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"ip_address" varchar(64),
	"user_agent" text,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	CONSTRAINT "user_roles_user_id_role_id_pk" PRIMARY KEY("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" varchar(64) NOT NULL,
	"national_code" varchar(10) NOT NULL,
	"mobile" varchar(11) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"password_hash" text NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"totp_secret_encrypted" text,
	"totp_enabled" boolean DEFAULT false NOT NULL,
	"failed_login_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "academic_years" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(16) NOT NULL,
	"title" varchar(64) NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"start_date" timestamp with time zone,
	"end_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_years_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "teaching_disciplines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(120) NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teaching_disciplines_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "org_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_code" varchar(32) NOT NULL,
	"name" varchar(200) NOT NULL,
	"unit_type" "unit_type" NOT NULL,
	"province" varchar(160),
	"district" varchar(120),
	"education_level" varchar(64),
	"gender_type" varchar(32),
	"shift_type" varchar(32),
	"location_type" varchar(32),
	"annex_status" varchar(64),
	"governance_type" varchar(64),
	"school_grade" integer,
	"complex_type" varchar(64),
	"activity_status" varchar(32),
	"is_active" boolean DEFAULT true NOT NULL,
	"postal_code" varchar(10),
	"phone" varchar(32),
	"address" text,
	"student_count_total" integer DEFAULT 0 NOT NULL,
	"student_count" integer DEFAULT 0 NOT NULL,
	"dorm_student_count" integer DEFAULT 0 NOT NULL,
	"inclusive_student_count" integer DEFAULT 0 NOT NULL,
	"lab_count" integer DEFAULT 0 NOT NULL,
	"workshop_count" integer DEFAULT 0 NOT NULL,
	"site_computer_count" integer DEFAULT 0 NOT NULL,
	"kitchen_count" integer DEFAULT 0 NOT NULL,
	"dining_hall_count" integer DEFAULT 0 NOT NULL,
	"janitor_room_count" integer DEFAULT 0 NOT NULL,
	"extra_data" jsonb,
	"source_meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "unit_staffing_needs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"org_unit_id" uuid NOT NULL,
	"role_type" "role_type" NOT NULL,
	"teaching_discipline_id" uuid,
	"required_hours" numeric(6, 2) NOT NULL,
	"required_headcount" integer,
	"notes" text,
	"source_meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"personnel_id" uuid NOT NULL,
	"org_unit_id" uuid NOT NULL,
	"role_type" "role_type" NOT NULL,
	"teaching_discipline_id" uuid,
	"decree_number" varchar(64),
	"obligated_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"non_obligated_hours" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"status" "assignment_status" DEFAULT 'active' NOT NULL,
	"start_date" timestamp with time zone,
	"end_date" timestamp with time zone,
	"notes" text,
	"extra_data" jsonb,
	"source_meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "personnel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"national_code" varchar(10) NOT NULL,
	"personnel_code" varchar(32),
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(120) NOT NULL,
	"father_name" varchar(100),
	"gender" varchar(16),
	"staff_category" "staff_category" DEFAULT 'school_staff' NOT NULL,
	"employment_type" varchar(64),
	"employment_status" varchar(64) DEFAULT 'شاغل' NOT NULL,
	"mobile" varchar(11),
	"degree" varchar(64),
	"study_field" varchar(160),
	"default_obligated_hours" numeric(5, 2) DEFAULT '24.00' NOT NULL,
	"qualified_roles" text[] DEFAULT '{}'::text[] NOT NULL,
	"extra_data" jsonb,
	"source_meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "personnel_qualified_disciplines" (
	"personnel_id" uuid NOT NULL,
	"teaching_discipline_id" uuid NOT NULL,
	CONSTRAINT "personnel_qualified_disciplines_personnel_id_teaching_discipline_id_pk" PRIMARY KEY("personnel_id","teaching_discipline_id")
);
--> statement-breakpoint
CREATE TABLE "personnel_yearly_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"personnel_id" uuid NOT NULL,
	"obligated_hours_target" numeric(5, 2) NOT NULL,
	"reduction_reason" varchar(160),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "saved_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(160) NOT NULL,
	"description" text,
	"dataset_key" varchar(64) NOT NULL,
	"query_spec" jsonb NOT NULL,
	"is_shared" boolean DEFAULT false NOT NULL,
	"shared_role_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ingestion_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_type" "ingestion_source" NOT NULL,
	"mode" "ingestion_mode" DEFAULT 'partial' NOT NULL,
	"target_entity" varchar(64) NOT NULL,
	"filename" varchar(255),
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"summary" jsonb,
	"executed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_org_unit_id_org_units_id_fk" FOREIGN KEY ("org_unit_id") REFERENCES "public"."org_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_teaching_discipline_id_teaching_disciplines_id_fk" FOREIGN KEY ("teaching_discipline_id") REFERENCES "public"."teaching_disciplines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_personnel_id_personnel_id_fk" FOREIGN KEY ("personnel_id") REFERENCES "public"."personnel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_org_unit_id_org_units_id_fk" FOREIGN KEY ("org_unit_id") REFERENCES "public"."org_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_teaching_discipline_id_teaching_disciplines_id_fk" FOREIGN KEY ("teaching_discipline_id") REFERENCES "public"."teaching_disciplines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_qualified_disciplines" ADD CONSTRAINT "personnel_qualified_disciplines_personnel_id_personnel_id_fk" FOREIGN KEY ("personnel_id") REFERENCES "public"."personnel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_qualified_disciplines" ADD CONSTRAINT "personnel_qualified_disciplines_teaching_discipline_id_teaching_disciplines_id_fk" FOREIGN KEY ("teaching_discipline_id") REFERENCES "public"."teaching_disciplines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_yearly_profiles" ADD CONSTRAINT "personnel_yearly_profiles_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_yearly_profiles" ADD CONSTRAINT "personnel_yearly_profiles_personnel_id_personnel_id_fk" FOREIGN KEY ("personnel_id") REFERENCES "public"."personnel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_yearly_profiles" ADD CONSTRAINT "personnel_yearly_profiles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_yearly_profiles" ADD CONSTRAINT "personnel_yearly_profiles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel_yearly_profiles" ADD CONSTRAINT "personnel_yearly_profiles_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_reports" ADD CONSTRAINT "saved_reports_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_runs" ADD CONSTRAINT "ingestion_runs_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_module_idx" ON "audit_logs" USING btree ("module");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "otp_codes_user_purpose_idx" ON "otp_codes" USING btree ("user_id","purpose");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_roles_role_id_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_active_uq" ON "users" USING btree ("username") WHERE "users"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_national_code_active_uq" ON "users" USING btree ("national_code") WHERE "users"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "teaching_disciplines_aliases_gin" ON "teaching_disciplines" USING gin ("aliases");--> statement-breakpoint
CREATE UNIQUE INDEX "org_units_unit_code_active_uq" ON "org_units" USING btree ("unit_code") WHERE "org_units"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "org_units_unit_type_idx" ON "org_units" USING btree ("unit_type");--> statement-breakpoint
CREATE INDEX "org_units_education_level_idx" ON "org_units" USING btree ("education_level");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_staffing_needs_active_uq" ON "unit_staffing_needs" USING btree ("academic_year_id","org_unit_id","role_type",COALESCE("teaching_discipline_id", '00000000-0000-0000-0000-000000000000')) WHERE "unit_staffing_needs"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "unit_staffing_needs_org_unit_idx" ON "unit_staffing_needs" USING btree ("org_unit_id");--> statement-breakpoint
CREATE INDEX "unit_staffing_needs_discipline_idx" ON "unit_staffing_needs" USING btree ("teaching_discipline_id");--> statement-breakpoint
CREATE INDEX "assignments_year_unit_idx" ON "assignments" USING btree ("academic_year_id","org_unit_id");--> statement-breakpoint
CREATE INDEX "assignments_year_personnel_idx" ON "assignments" USING btree ("academic_year_id","personnel_id");--> statement-breakpoint
CREATE INDEX "assignments_discipline_idx" ON "assignments" USING btree ("teaching_discipline_id");--> statement-breakpoint
CREATE UNIQUE INDEX "personnel_national_code_active_uq" ON "personnel" USING btree ("national_code") WHERE "personnel"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "personnel_code_active_uq" ON "personnel" USING btree ("personnel_code") WHERE "personnel"."deleted_at" IS NULL AND "personnel"."personnel_code" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "personnel_name_idx" ON "personnel" USING btree ("last_name","first_name");--> statement-breakpoint
CREATE INDEX "personnel_qualified_roles_gin" ON "personnel" USING gin ("qualified_roles");--> statement-breakpoint
CREATE INDEX "pqd_discipline_id_idx" ON "personnel_qualified_disciplines" USING btree ("teaching_discipline_id");--> statement-breakpoint
CREATE UNIQUE INDEX "personnel_yearly_profiles_active_uq" ON "personnel_yearly_profiles" USING btree ("academic_year_id","personnel_id") WHERE "personnel_yearly_profiles"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "personnel_yearly_profiles_personnel_idx" ON "personnel_yearly_profiles" USING btree ("personnel_id");--> statement-breakpoint
CREATE INDEX "saved_reports_owner_idx" ON "saved_reports" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "ingestion_runs_created_at_idx" ON "ingestion_runs" USING btree ("created_at");