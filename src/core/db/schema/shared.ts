/** Provenance metadata stored in `source_meta` on ingestible records. */
export interface SourceMeta {
  sourceType: "manual" | "excel_upload" | "automated_connector";
  manualOverrides: string[];
  lastRunId?: string;
}
