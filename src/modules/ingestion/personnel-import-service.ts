import { and, eq, inArray, isNull } from "drizzle-orm";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { ingestionRuns, personnel } from "@/core/db/schema";
import { requirePermission } from "@/core/rbac/permissions";
import {
  applyNationalCodeCorrections,
  parseHrPersonnelRows,
  splitHrCsvRows,
  type ParsedHrPersonnelRecord,
  type RejectedHrPersonnelRow,
} from "./parsers/hr-personnel";

export interface PersonnelImportInput {
  filename?: string;
  /** CSV text, already converted from the uploaded spreadsheet. */
  csv: string;
  /** Parser row number -> corrected national code, for incomplete rows. */
  corrections?: Record<string, string>;
}

export interface PersonnelImportPreview {
  totalRows: number;
  accepted: number;
  newCount: number;
  existingCount: number;
  rejected: RejectedHrPersonnelRow[];
  warnings: Array<{ message: string; count: number }>;
}

export interface PersonnelImportOutcome {
  runId: string;
  inserted: number;
  updated: number;
  skipped: number;
  rejected: RejectedHrPersonnelRow[];
}

type PersonnelRow = typeof personnel.$inferSelect;

interface AnalyzedCsv {
  records: ParsedHrPersonnelRecord[];
  rejected: RejectedHrPersonnelRow[];
  warnings: Array<{ message: string; count: number }>;
  totalRows: number;
}

function analyzeCsv(input: PersonnelImportInput): AnalyzedCsv {
  const rows = applyNationalCodeCorrections(
    splitHrCsvRows(input.csv),
    input.corrections ?? {}
  );
  const parsed = parseHrPersonnelRows(rows);

  const warnings = new Map<string, number>();
  for (const record of parsed.records) {
    for (const warning of record.warnings) {
      warnings.set(warning, (warnings.get(warning) ?? 0) + 1);
    }
  }

  return {
    records: parsed.records,
    rejected: parsed.rejectedRows,
    warnings: [...warnings.entries()]
      .map(([message, count]) => ({ message, count }))
      .sort((a, b) => b.count - a.count),
    totalRows: Math.max(0, rows.length - 1),
  };
}

/**
 * A personnel code owned by another active person would trip the unique index
 * mid-batch, so those rows are reported instead of aborting the whole import.
 */
async function splitPersonnelCodeConflicts(
  records: ParsedHrPersonnelRecord[]
): Promise<{
  records: ParsedHrPersonnelRecord[];
  rejected: RejectedHrPersonnelRow[];
}> {
  const codes = Array.from(
    new Set(records.map((record) => record.personnelCode).filter(Boolean))
  );
  if (codes.length === 0) return { records, rejected: [] };

  const owners = await db
    .select({
      id: personnel.id,
      personnelCode: personnel.personnelCode,
      nationalCode: personnel.nationalCode,
    })
    .from(personnel)
    .where(
      and(
        inArray(personnel.personnelCode, codes),
        isNull(personnel.deletedAt)
      )
    );
  const ownerByCode = new Map(
    owners.map((owner) => [owner.personnelCode as string, owner])
  );

  const kept: ParsedHrPersonnelRecord[] = [];
  const rejected: RejectedHrPersonnelRow[] = [];
  for (const record of records) {
    const owner = record.personnelCode
      ? ownerByCode.get(record.personnelCode)
      : undefined;
    if (owner && owner.nationalCode !== record.nationalCode) {
      rejected.push({
        rowNumber: record.rowNumber,
        personnelCode: record.personnelCode,
        fullName: `${record.firstName} ${record.lastName}`,
        rawNationalCode: record.nationalCode,
        employmentStatus: record.employmentStatus,
        reason: "شماره پرسنلی برای کارمند دیگری ثبت شده است",
      });
    } else {
      kept.push(record);
    }
  }
  return { records: kept, rejected };
}

/** Parse the file and compare it with the database without writing anything. */
export async function previewPersonnelImport(
  actor: SessionUser | null | undefined,
  input: PersonnelImportInput
): Promise<PersonnelImportPreview> {
  requirePermission(actor, "personnel:edit");

  const analysis = analyzeCsv(input);
  const conflicts = await splitPersonnelCodeConflicts(analysis.records);

  const nationalCodes = conflicts.records.map((record) => record.nationalCode);
  const existing =
    nationalCodes.length > 0
      ? await db
          .select({ nationalCode: personnel.nationalCode })
          .from(personnel)
          .where(
            and(
              inArray(personnel.nationalCode, nationalCodes),
              isNull(personnel.deletedAt)
            )
          )
      : [];
  const existingSet = new Set(existing.map((row) => row.nationalCode));

  return {
    totalRows: analysis.totalRows,
    accepted: conflicts.records.length,
    newCount: conflicts.records.filter(
      (record) => !existingSet.has(record.nationalCode)
    ).length,
    existingCount: conflicts.records.filter((record) =>
      existingSet.has(record.nationalCode)
    ).length,
    rejected: [...analysis.rejected, ...conflicts.rejected],
    warnings: analysis.warnings,
  };
}

function valuesEqual(incoming: unknown, current: unknown): boolean {
  if (incoming instanceof Date && current instanceof Date) {
    return incoming.getTime() === current.getTime();
  }
  return incoming === current;
}

/**
 * Only source-owned fields change: a field listed in the record's
 * manual_overrides was edited by an operator and is never overwritten, and an
 * empty source cell never erases an existing value.
 */
function sourceChanges(
  record: ParsedHrPersonnelRecord,
  existing: PersonnelRow
): Record<string, unknown> {
  const overrides = new Set(existing.sourceMeta?.manualOverrides ?? []);
  const changes: Record<string, unknown> = {};

  const put = (field: string, incoming: unknown, current: unknown) => {
    if (overrides.has(field)) return;
    if (incoming === null || incoming === undefined) return;
    if (valuesEqual(incoming, current)) return;
    changes[field] = incoming;
  };

  put("personnelCode", record.personnelCode, existing.personnelCode);
  put("firstName", record.firstName, existing.firstName);
  put("lastName", record.lastName, existing.lastName);
  put("fatherName", record.fatherName, existing.fatherName);
  put("gender", record.gender, existing.gender);
  put("staffCategory", record.staffCategory, existing.staffCategory);
  put("employmentType", record.employmentType, existing.employmentType);
  put("employmentStatus", record.employmentStatus, existing.employmentStatus);
  put("currentStatus", record.currentStatus, existing.currentStatus);
  put("employmentState", record.employmentState, existing.employmentState);
  put("payrollStatus", record.payrollStatus, existing.payrollStatus);
  put("mobile", record.mobile, existing.mobile);
  put("phone", record.phone, existing.phone);
  put("birthDate", record.birthDate, existing.birthDate);
  put("serviceYears", record.serviceYears, existing.serviceYears);
  put("serviceMonths", record.serviceMonths, existing.serviceMonths);
  put("serviceDays", record.serviceDays, existing.serviceDays);
  put("degree", record.degree, existing.degree);
  put("studyField", record.studyField, existing.studyField);
  put(
    "occupationalCategory",
    record.occupationalCategory,
    existing.occupationalCategory
  );
  put("primaryJobFamily", record.primaryJobFamily, existing.primaryJobFamily);
  put("currentJobFamily", record.currentJobFamily, existing.currentJobFamily);
  put("teachingJobFamily", record.teachingJobFamily, existing.teachingJobFamily);
  put("primaryPostTitle", record.primaryPostTitle, existing.primaryPostTitle);
  put(
    "educationalPostTitle",
    record.educationalPostTitle,
    existing.educationalPostTitle
  );

  if (!overrides.has("extraData")) {
    const current = (existing.extraData ?? {}) as Record<string, unknown>;
    const merged = { ...current, ...(record.extraData ?? {}) };
    if (JSON.stringify(merged) !== JSON.stringify(current)) {
      changes.extraData = merged;
    }
  }

  return changes;
}

function insertValues(
  record: ParsedHrPersonnelRecord,
  actorId: string,
  runId: string
): typeof personnel.$inferInsert {
  return {
    nationalCode: record.nationalCode,
    personnelCode: record.personnelCode || null,
    firstName: record.firstName,
    lastName: record.lastName,
    fatherName: record.fatherName,
    gender: record.gender,
    staffCategory: record.staffCategory,
    employmentType: record.employmentType,
    employmentStatus: record.employmentStatus,
    currentStatus: record.currentStatus,
    employmentState: record.employmentState,
    payrollStatus: record.payrollStatus,
    mobile: record.mobile,
    phone: record.phone,
    birthDate: record.birthDate,
    serviceYears: record.serviceYears,
    serviceMonths: record.serviceMonths,
    serviceDays: record.serviceDays,
    degree: record.degree,
    studyField: record.studyField,
    occupationalCategory: record.occupationalCategory,
    primaryJobFamily: record.primaryJobFamily,
    currentJobFamily: record.currentJobFamily,
    teachingJobFamily: record.teachingJobFamily,
    primaryPostTitle: record.primaryPostTitle,
    educationalPostTitle: record.educationalPostTitle,
    extraData: record.extraData,
    sourceMeta: {
      sourceType: "excel_upload",
      manualOverrides: [],
      lastRunId: runId,
    },
    createdBy: actorId,
    updatedBy: actorId,
  };
}

/**
 * Merge a parsed Ministry file into personnel keyed by national code: new
 * people are added, known people get only non-manual fields refreshed, and the
 * run is recorded in ingestion_runs with one audit event.
 */
export async function importPersonnelFromCsv(
  actor: SessionUser | null | undefined,
  input: PersonnelImportInput,
  ipAddress?: string
): Promise<PersonnelImportOutcome> {
  requirePermission(actor, "personnel:edit");

  const analysis = analyzeCsv(input);
  const conflicts = await splitPersonnelCodeConflicts(analysis.records);
  const records = conflicts.records;
  const rejected = [...analysis.rejected, ...conflicts.rejected];

  const runId = crypto.randomUUID();

  return withAudit(
    async (tx) => {
      const existingRows =
        records.length > 0
          ? await tx
              .select()
              .from(personnel)
              .where(
                and(
                  inArray(
                    personnel.nationalCode,
                    records.map((record) => record.nationalCode)
                  ),
                  isNull(personnel.deletedAt)
                )
              )
              .for("update")
          : [];
      const existingByNationalCode = new Map(
        existingRows.map((row) => [row.nationalCode, row])
      );

      let inserted = 0;
      let updated = 0;
      let skipped = 0;
      const inserts: Array<typeof personnel.$inferInsert> = [];

      for (const record of records) {
        const existing = existingByNationalCode.get(record.nationalCode);
        if (!existing) {
          inserts.push(insertValues(record, actor.id, runId));
          inserted += 1;
          continue;
        }

        const changes = sourceChanges(record, existing);
        if (Object.keys(changes).length === 0) {
          skipped += 1;
          continue;
        }

        await tx
          .update(personnel)
          .set({
            ...changes,
            sourceMeta: {
              ...(existing.sourceMeta ?? {
                sourceType: "excel_upload",
                manualOverrides: [],
              }),
              lastRunId: runId,
            },
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(personnel.id, existing.id));
        updated += 1;
      }

      if (inserts.length > 0) {
        await tx.insert(personnel).values(inserts);
      }

      await tx.insert(ingestionRuns).values({
        id: runId,
        sourceType: "excel_upload",
        mode: "partial",
        targetEntity: "personnel",
        filename: input.filename?.slice(0, 255) ?? null,
        insertedCount: inserted,
        updatedCount: updated,
        errorCount: rejected.length,
        summary: {
          totalRows: analysis.totalRows,
          accepted: records.length,
          skipped,
          warnings: analysis.warnings,
          corrections: Object.keys(input.corrections ?? {}).length,
        },
        executedBy: actor.id,
      });

      return { runId, inserted, updated, skipped, rejected };
    },
    (result) => ({
      actorId: actor.id,
      action: "personnel.import",
      module: "personnel",
      entityId: result.runId,
      metadata: {
        inserted: result.inserted,
        updated: result.updated,
        skipped: result.skipped,
        rejected: result.rejected.length,
      },
      ipAddress,
    })
  );
}
