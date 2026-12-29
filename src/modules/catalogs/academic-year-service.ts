import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { academicYears } from "@/core/db/schema";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
} from "@/core/rbac/permissions";
import { assertUuid, parseOrThrow } from "./internal";

const createAcademicYearSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v))
    .refine((v) => /^\d{4}-\d{4}$/.test(v), {
      message: "کد سال تحصیلی باید در قالب 1405-1406 باشد.",
    }),
  title: z.string().trim().min(2).max(64).transform(normalizePersianText),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
});

export async function listAcademicYears(actor: SessionUser | null | undefined) {
  requireAuthenticated(actor);
  return db.select().from(academicYears).orderBy(desc(academicYears.code));
}

export async function createAcademicYear(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createAcademicYearSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  const data = parseOrThrow(createAcademicYearSchema, input);

  const existing = await db
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(eq(academicYears.code, data.code))
    .limit(1);
  if (existing.length > 0) {
    throw new ConflictError("این سال تحصیلی قبلاً ثبت شده است.");
  }

  const [created] = await db
    .insert(academicYears)
    .values({
      code: data.code,
      title: data.title,
      isCurrent: false,
      startDate: data.startDate ?? null,
      endDate: data.endDate ?? null,
    })
    .returning()
    .catch((err) =>
      rethrowUniqueConflict(err, "این سال تحصیلی قبلاً ثبت شده است.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.academic_year.create",
    module: "catalogs",
    entityId: created.id,
    metadata: { code: created.code, title: created.title },
    ipAddress,
  });

  return created;
}

export async function setCurrentAcademicYear(
  actor: SessionUser | null | undefined,
  academicYearId: string,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  assertUuid(academicYearId, "سال تحصیلی نامعتبر است.");

  const updated = await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(academicYears)
      .where(eq(academicYears.id, academicYearId))
      .limit(1);
    if (!target) {
      throw new NotFoundError("سال تحصیلی یافت نشد.");
    }

    await tx
      .update(academicYears)
      .set({ isCurrent: false })
      .where(eq(academicYears.isCurrent, true));
    const [row] = await tx
      .update(academicYears)
      .set({ isCurrent: true })
      .where(eq(academicYears.id, academicYearId))
      .returning();
    return row;
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.academic_year.set_current",
    module: "catalogs",
    entityId: updated.id,
    metadata: { code: updated.code },
    ipAddress,
  });

  return updated;
}
