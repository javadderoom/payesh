ALTER TABLE "org_units" ADD COLUMN "dependency_parent_key" uuid;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "parent_school_id" uuid;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "sub_modality" varchar(64);--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "classroom_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "computer_room_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "is_shahed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "is_quranic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "email" varchar(160);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "postal_code" varchar(10);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "hire_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "retirement_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "destination_org_unit" varchar(200);--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_parent_school_id_org_units_id_fk" FOREIGN KEY ("parent_school_id") REFERENCES "public"."org_units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "org_units_parent_school_active_idx" ON "org_units" USING btree ("parent_school_id") WHERE "org_units"."deleted_at" IS NULL AND "org_units"."parent_school_id" IS NOT NULL;