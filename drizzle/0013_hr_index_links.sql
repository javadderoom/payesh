ALTER TABLE "hr_indexes"
  ADD COLUMN IF NOT EXISTS "linked_position_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
  ADD COLUMN IF NOT EXISTS "linked_role_types" text[] DEFAULT '{}'::text[] NOT NULL,
  ADD COLUMN IF NOT EXISTS "effective_ratio" numeric(5, 2) DEFAULT '80.00' NOT NULL,
  ADD COLUMN IF NOT EXISTS "quota_scope" varchar(24) DEFAULT 'all' NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes"
    ADD CONSTRAINT "hr_indexes_effective_ratio_range_chk"
    CHECK ("effective_ratio" >= 0 AND "effective_ratio" <= 100);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hr_indexes"
    ADD CONSTRAINT "hr_indexes_quota_scope_chk"
    CHECK ("quota_scope" IN ('all', 'non_public', 'non_obligated'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
