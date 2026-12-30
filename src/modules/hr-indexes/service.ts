import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { academicYears } from "@/core/db/schema/catalogs";
import { hrIndexes } from "@/core/db/schema/hr-indexes";
import type { SourceMeta } from "@/core/db/schema/shared";
import {
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  hrIndexInputSchema,
  hrIndexUpdateSchema,
  inferHrIndexUnitFromTitle,
  type HrIndexImportRow,
  type HrIndexInput,
  type HrIndexUpdateInput,
} from "./validators";
import {
  HR_INDEX_STATUS_LABELS,
  HR_INDEX_UNIT_LABELS,
  summarizeHrIndexes,
  type HrIndexRow,
  type HrIndexStatus,
  type HrIndexSummary,
  type HrIndexUnitTotals,
} from "./shared";

export {
  HR_INDEX_STATUS_LABELS,
  HR_INDEX_UNIT_LABELS,
  summarizeHrIndexes,
  type HrIndexRow,
  type HrIndexStatus,
  type HrIndexSummary,
  type HrIndexUnitTotals,
};

export interface HrIndexesResult {
  academicYear: { id: string; code: string; title: string } | null;
  rows: HrIndexRow[];
  summary: HrIndexSummary;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function formatNumeric(value: number): string {
  return round2(value).toFixed(2);
}

function computeStatus(allocated: number, used: number): HrIndexStatus {
  if (allocated <= 0 && used <= 0) return "zero";
  if (used > allocated) return "exceeded";
  if (used === allocated) return "full";
  return "available";
}

async function resolveAcademicYear(
  academicYearId?: string
): Promise<{ id: string; code: string; title: string } | null> {
  if (academicYearId) {
    if (!UUID_RE.test(academicYearId)) {
      throw new ValidationError("شناسه سال تحصیلی معتبر نیست.");
    }
    const [found] = await db
      .select({
        id: academicYears.id,
        code: academicYears.code,
        title: academicYears.title,
      })
      .from(academicYears)
      .where(eq(academicYears.id, academicYearId))
      .limit(1);
    if (!found) {
      throw new NotFoundError("سال تحصیلی انتخاب‌شده یافت نشد.");
    }
    return found;
  }

  const [current] = await db
    .select({
      id: academicYears.id,
      code: academicYears.code,
      title: academicYears.title,
    })
    .from(academicYears)
    .orderBy(desc(academicYears.isCurrent), desc(academicYears.code))
    .limit(1);

  return current ?? null;
}

function mapDbRow(row: typeof hrIndexes.$inferSelect): HrIndexRow {
  const allocated = round2(Number(row.allocatedValue));
  const used = round2(Number(row.usedValue));
  const remaining = round2(allocated - used);
  const changeReq = round2(Number(row.changeRequestValue));
  const status = computeStatus(allocated, used);

  return {
    id: row.id,
    academicYearId: row.academicYearId,
    rowNumber: row.rowNumber,
    districtCode: row.districtCode,
    districtName: row.districtName,
    title: row.title,
    unit: row.unit,
    allocatedValue: allocated,
    usedValue: used,
    remainingValue: remaining,
    changeRequestValue: changeReq,
    utilizationPercent:
      allocated > 0 ? Math.round((used / allocated) * 1000) / 10 : null,
    status,
    linkedPositionIds: row.linkedPositionIds ?? [],
    linkedRoleTypes: row.linkedRoleTypes ?? [],
    effectiveRatio: round2(Number(row.effectiveRatio ?? 80)),
    quotaScope: row.quotaScope ?? "all",
    notes: row.notes,
    updatedAt: row.updatedAt,
  };
}

/** List ALL HR index rows (including zero-allocated rows) for a given or current academic year. */
export async function listHrIndexes(
  actor: SessionUser | null | undefined,
  options?: { academicYearId?: string }
): Promise<HrIndexesResult> {
  requirePermission(actor, "reports:view");
  requirePermission(actor, "org_units:view");

  const year = await resolveAcademicYear(options?.academicYearId);
  if (!year) {
    return {
      academicYear: null,
      rows: [],
      summary: summarizeHrIndexes([]),
    };
  }

  const dbRows = await db
    .select()
    .from(hrIndexes)
    .where(and(eq(hrIndexes.academicYearId, year.id), isNull(hrIndexes.deletedAt)))
    .orderBy(
      sql`${hrIndexes.rowNumber} ASC NULLS LAST`,
      asc(hrIndexes.title)
    );

  const rows = dbRows.map(mapDbRow);
  return {
    academicYear: year,
    rows,
    summary: summarizeHrIndexes(rows),
  };
}

/** Idempotently create or update an HR index row by `(academicYearId, districtCode, title)`. */
export async function upsertHrIndex(
  actor: SessionUser | null | undefined,
  rawInput: HrIndexInput,
  ipAddress?: string,
  sourceMeta?: SourceMeta
): Promise<HrIndexRow> {
  requirePermission(actor, "org_units:edit");

  const parsed = hrIndexInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "اطلاعات شاخص معتبر نیست."
    );
  }
  const input = parsed.data;
  const unit = input.unit ?? inferHrIndexUnitFromTitle(input.title);
  const districtKey = input.districtCode ?? "";

  const { saved, wasExisting } = await db
    .transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(hrIndexes)
        .where(
          and(
            eq(hrIndexes.academicYearId, input.academicYearId),
            sql`COALESCE(${hrIndexes.districtCode}, '') = ${districtKey}`,
            eq(hrIndexes.title, input.title),
            isNull(hrIndexes.deletedAt)
          )
        )
        .for("update")
        .limit(1);

      const [row] = existing
        ? await tx
            .update(hrIndexes)
            .set({
              rowNumber:
                input.rowNumber !== undefined ? input.rowNumber : existing.rowNumber,
              districtCode:
                input.districtCode !== undefined
                  ? input.districtCode
                  : existing.districtCode,
              districtName:
                input.districtName !== undefined
                  ? input.districtName
                  : existing.districtName,
              unit,
              allocatedValue: formatNumeric(input.allocatedValue),
              usedValue: formatNumeric(input.usedValue),
              changeRequestValue: formatNumeric(input.changeRequestValue),
              ...(input.linkedPositionIds !== undefined
                ? { linkedPositionIds: Array.from(new Set(input.linkedPositionIds)) }
                : {}),
              ...(input.linkedRoleTypes !== undefined
                ? { linkedRoleTypes: Array.from(new Set(input.linkedRoleTypes)) }
                : {}),
              ...(input.effectiveRatio !== undefined
                ? { effectiveRatio: formatNumeric(input.effectiveRatio) }
                : {}),
              ...(input.quotaScope !== undefined
                ? { quotaScope: input.quotaScope }
                : {}),
              notes: input.notes !== undefined ? input.notes : existing.notes,
              ...(sourceMeta ? { sourceMeta } : {}),
              updatedAt: new Date(),
              updatedBy: actor.id,
            })
            .where(eq(hrIndexes.id, existing.id))
            .returning()
        : await tx
            .insert(hrIndexes)
            .values({
              academicYearId: input.academicYearId,
              rowNumber: input.rowNumber ?? null,
              districtCode: input.districtCode ?? null,
              districtName: input.districtName ?? null,
              title: input.title,
              unit,
              allocatedValue: formatNumeric(input.allocatedValue),
              usedValue: formatNumeric(input.usedValue),
              changeRequestValue: formatNumeric(input.changeRequestValue),
              linkedPositionIds: Array.from(new Set(input.linkedPositionIds ?? [])),
              linkedRoleTypes: Array.from(new Set(input.linkedRoleTypes ?? [])),
              effectiveRatio: formatNumeric(input.effectiveRatio ?? 80),
              quotaScope: input.quotaScope ?? "all",
              notes: input.notes ?? null,
              sourceMeta: sourceMeta ?? { sourceType: "manual", manualOverrides: [] },
              createdBy: actor.id,
              updatedBy: actor.id,
            })
            .returning();

      return { saved: row, wasExisting: Boolean(existing) };
    })
    .catch((err) =>
      rethrowUniqueConflict(err, "این ردیف شاخص قبلاً در این سال تحصیلی ثبت شده است.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: wasExisting ? "hr_index.update" : "hr_index.create",
    module: "hr_indexes",
    entityId: saved.id,
    metadata: {
      academicYearId: saved.academicYearId,
      title: saved.title,
      unit: saved.unit,
      allocatedValue: Number(saved.allocatedValue),
      usedValue: Number(saved.usedValue),
    },
    ipAddress,
  });

  return mapDbRow(saved);
}

/** Update an existing HR index row by ID. */
export async function updateHrIndex(
  actor: SessionUser | null | undefined,
  id: string,
  rawInput: HrIndexUpdateInput,
  ipAddress?: string
): Promise<HrIndexRow> {
  requirePermission(actor, "org_units:edit");
  if (!UUID_RE.test(id)) {
    throw new ValidationError("شناسه شاخص معتبر نیست.");
  }

  const parsed = hrIndexUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "اطلاعات شاخص معتبر نیست."
    );
  }
  const input = parsed.data;
  const unit = input.unit ?? inferHrIndexUnitFromTitle(input.title);

  const [existing] = await db
    .select()
    .from(hrIndexes)
    .where(and(eq(hrIndexes.id, id), isNull(hrIndexes.deletedAt)))
    .limit(1);
  if (!existing) {
    throw new NotFoundError("ردیف شاخص مورد نظر یافت نشد.");
  }

  const [updated] = await db
    .update(hrIndexes)
    .set({
      rowNumber:
        input.rowNumber !== undefined ? input.rowNumber : existing.rowNumber,
      districtCode:
        input.districtCode !== undefined
          ? input.districtCode
          : existing.districtCode,
      districtName:
        input.districtName !== undefined
          ? input.districtName
          : existing.districtName,
      title: input.title,
      unit,
      allocatedValue: formatNumeric(input.allocatedValue),
      usedValue: formatNumeric(input.usedValue),
      changeRequestValue: formatNumeric(input.changeRequestValue),
      ...(input.linkedPositionIds !== undefined
        ? { linkedPositionIds: Array.from(new Set(input.linkedPositionIds)) }
        : {}),
      ...(input.linkedRoleTypes !== undefined
        ? { linkedRoleTypes: Array.from(new Set(input.linkedRoleTypes)) }
        : {}),
      ...(input.effectiveRatio !== undefined
        ? { effectiveRatio: formatNumeric(input.effectiveRatio) }
        : {}),
      ...(input.quotaScope !== undefined ? { quotaScope: input.quotaScope } : {}),
      notes: input.notes !== undefined ? input.notes : existing.notes,
      updatedAt: new Date(),
      updatedBy: actor.id,
    })
    .where(eq(hrIndexes.id, id))
    .returning();

  await logAuditEvent({
    actorId: actor.id,
    action: "hr_index.update",
    module: "hr_indexes",
    entityId: updated.id,
    metadata: {
      title: updated.title,
      before: {
        allocatedValue: Number(existing.allocatedValue),
        usedValue: Number(existing.usedValue),
        changeRequestValue: Number(existing.changeRequestValue),
      },
      after: {
        allocatedValue: Number(updated.allocatedValue),
        usedValue: Number(updated.usedValue),
        changeRequestValue: Number(updated.changeRequestValue),
      },
    },
    ipAddress,
  });

  return mapDbRow(updated);
}

/** Soft-delete an HR index row. */
export async function deleteHrIndex(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
): Promise<void> {
  requirePermission(actor, "org_units:edit");
  if (!UUID_RE.test(id)) {
    throw new ValidationError("شناسه شاخص معتبر نیست.");
  }

  const [deleted] = await db
    .update(hrIndexes)
    .set({
      deletedAt: new Date(),
      deletedBy: actor.id,
      updatedAt: new Date(),
      updatedBy: actor.id,
    })
    .where(and(eq(hrIndexes.id, id), isNull(hrIndexes.deletedAt)))
    .returning();

  if (!deleted) {
    throw new NotFoundError("ردیف شاخص مورد نظر یافت نشد.");
  }

  await logAuditEvent({
    actorId: actor.id,
    action: "hr_index.delete",
    module: "hr_indexes",
    entityId: deleted.id,
    metadata: { title: deleted.title, academicYearId: deleted.academicYearId },
    ipAddress,
  });
}

/** Atomically upsert a batch of HR index rows (preserving zero rows). */
export async function importHrIndexes(
  actor: SessionUser | null | undefined,
  input: {
    academicYearId: string;
    rows: readonly HrIndexImportRow[];
    sourceMeta?: SourceMeta;
  },
  ipAddress?: string
): Promise<{ inserted: number; updated: number; total: number }> {
  requirePermission(actor, "org_units:edit");

  const year = await resolveAcademicYear(input.academicYearId);
  if (!year) {
    throw new NotFoundError("سال تحصیلی انتخاب‌شده یافت نشد.");
  }
  if (input.rows.length === 0) {
    throw new ValidationError("فهرست ردیف‌های شاخص خالی است.");
  }

  let inserted = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    const existingRows = await tx
      .select({
        id: hrIndexes.id,
        rowNumber: hrIndexes.rowNumber,
        districtCode: hrIndexes.districtCode,
        title: hrIndexes.title,
      })
      .from(hrIndexes)
      .where(and(eq(hrIndexes.academicYearId, year.id), isNull(hrIndexes.deletedAt)))
      .for("update");
    const existingByKey = new Map(
      existingRows.map((r) => [`${r.districtCode ?? ""}::${r.title}`, r])
    );
    const toInsert: Array<typeof hrIndexes.$inferInsert> = [];

    for (const row of input.rows) {
      const districtKey = row.districtCode ?? "";
      const key = `${districtKey}::${row.title}`;
      const unit = row.unit ?? inferHrIndexUnitFromTitle(row.title);
      const existing = existingByKey.get(key);

      if (existing) {
        await tx
          .update(hrIndexes)
          .set({
            rowNumber: row.rowNumber ?? existing.rowNumber,
            districtCode: row.districtCode ?? null,
            districtName: row.districtName ?? null,
            unit,
            allocatedValue: formatNumeric(row.allocatedValue),
            usedValue: formatNumeric(row.usedValue),
            changeRequestValue: formatNumeric(row.changeRequestValue),
            notes: row.notes ?? null,
            ...(input.sourceMeta ? { sourceMeta: input.sourceMeta } : {}),
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(hrIndexes.id, existing.id));
        updated += 1;
      } else {
        toInsert.push({
          academicYearId: year.id,
          rowNumber: row.rowNumber ?? null,
          districtCode: row.districtCode ?? null,
          districtName: row.districtName ?? null,
          title: row.title,
          unit,
          allocatedValue: formatNumeric(row.allocatedValue),
          usedValue: formatNumeric(row.usedValue),
          changeRequestValue: formatNumeric(row.changeRequestValue),
          notes: row.notes ?? null,
          sourceMeta: input.sourceMeta ?? {
            sourceType: "excel_upload",
            manualOverrides: [],
          },
          createdBy: actor.id,
          updatedBy: actor.id,
        });
        existingByKey.set(key, {
          id: "",
          rowNumber: row.rowNumber ?? null,
          districtCode: row.districtCode ?? null,
          title: row.title,
        });
        inserted += 1;
      }
    }

    if (toInsert.length > 0) {
      await tx.insert(hrIndexes).values(toInsert);
    }
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "hr_index.import",
    module: "hr_indexes",
    metadata: {
      academicYearId: year.id,
      inserted,
      updated,
      total: input.rows.length,
    },
    ipAddress,
  });

  return { inserted, updated, total: input.rows.length };
}
