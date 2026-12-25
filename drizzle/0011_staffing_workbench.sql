ALTER TYPE "public"."assignment_status" ADD VALUE 'draft' BEFORE 'transferred';--> statement-breakpoint
ALTER TABLE "org_units" ADD COLUMN "is_pool_unit" boolean;