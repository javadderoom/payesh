import type { SourceMeta } from "@/core/db/schema/org-units";

export type IngestionSourceType = SourceMeta["sourceType"];

export interface IngestionBatchResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}

export interface IngestionAdapter<TInput, TNormalized> {
  readonly sourceType: IngestionSourceType;
  parse(input: TInput): Promise<TNormalized[]>;
}

/** Record manually edited field names in source_meta without losing prior overrides. */
export function markManualOverrides(
  existing: SourceMeta | null | undefined,
  fields: string[]
): SourceMeta {
  const overrideSet = new Set(existing?.manualOverrides ?? []);
  for (const field of fields) {
    overrideSet.add(field);
  }
  return {
    sourceType: "manual",
    manualOverrides: Array.from(overrideSet),
    ...(existing?.lastRunId ? { lastRunId: existing.lastRunId } : {}),
  };
}
