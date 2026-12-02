CREATE TABLE "position_catalog" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(48) NOT NULL,
	"title" varchar(120) NOT NULL,
	"role_type" "role_type" NOT NULL,
	"default_obligated_hours" numeric(5, 2) NOT NULL,
	"requires_discipline" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "position_catalog_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "personnel" ALTER COLUMN "default_obligated_hours" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "personnel" ALTER COLUMN "default_obligated_hours" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD COLUMN "position_id" uuid;--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "position_id" uuid;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "primary_position_id" uuid;--> statement-breakpoint
ALTER TABLE "unit_staffing_needs" ADD CONSTRAINT "unit_staffing_needs_position_id_position_catalog_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."position_catalog"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_position_id_position_catalog_id_fk" FOREIGN KEY ("position_id") REFERENCES "public"."position_catalog"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_primary_position_id_position_catalog_id_fk" FOREIGN KEY ("primary_position_id") REFERENCES "public"."position_catalog"("id") ON DELETE set null ON UPDATE no action;