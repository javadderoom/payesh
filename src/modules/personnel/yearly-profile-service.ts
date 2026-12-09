import { and, eq, isNull, or } from "drizzle-orm";
import type { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import {
  academicYears,
  personnel,
  personnelYearlyProfiles,
} from "@/core/db/schema";
import { NotFoundError, requirePermission } from "@/core/rbac/permissions";
import { parseOrThrow } from "./internal";
import { upsertYearlyProfileSchema } from "./validators";

/** Set or update a personnel's yearly effective obligated hours without altering defaultObligatedHours. */
export async function upsertPersonnelYearlyProfile(
  actor: SessionUser | null | undefined,
  input: z.input<typeof upsertYearlyProfileSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(upsertYearlyProfileSchema, input);

  const { record, existingBefore } = await db
    .transaction(async (tx) => {
      const [year] = await tx
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(eq(academicYears.id, data.academicYearId))
        .limit(1);
      if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");

      const [person] = await tx
        .select({ id: personnel.id })
        .from(personnel)
        .where(and(eq(personnel.id, data.personnelId), isNull(personnel.deletedAt)))
        .limit(1);
      if (!person) throw new NotFoundError("پرونده پرسنلی یافت نشد.");

      const [existing] = await tx
        .select()
        .from(personnelYearlyProfiles)
        .where(
          and(
            eq(personnelYearlyProfiles.academicYearId, data.academicYearId),
            eq(personnelYearlyProfiles.personnelId, data.personnelId),
            isNull(personnelYearlyProfiles.deletedAt)
          )
        )
        .for("update")
        .limit(1);

      const now = new Date();
      if (existing) {
        const [updated] = await tx
          .update(personnelYearlyProfiles)
          .set({
            obligatedHoursTarget: data.obligatedHoursTarget.toFixed(2),
            reductionReason:
              data.reductionReason !== undefined
                ? data.reductionReason
                : existing.reductionReason,
            notes: data.notes !== undefined ? data.notes : existing.notes,
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(personnelYearlyProfiles.id, existing.id))
          .returning();

        return { record: updated, existingBefore: existing };
      }

      const [created] = await tx
        .insert(personnelYearlyProfiles)
        .values({
          academicYearId: data.academicYearId,
          personnelId: data.personnelId,
          obligatedHoursTarget: data.obligatedHoursTarget.toFixed(2),
          reductionReason: data.reductionReason ?? null,
          notes: data.notes ?? null,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return { record: created, existingBefore: null };
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "پروفایل موظفی سالانه برای این پرسنل و سال تحصیلی قبلاً ثبت شده است."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: existingBefore
      ? "personnel_yearly_profile.update"
      : "personnel_yearly_profile.create",
    module: "personnel",
    entityId: record.id,
    metadata: {
      academicYearId: data.academicYearId,
      personnelId: data.personnelId,
      beforeHours: existingBefore?.obligatedHoursTarget ?? null,
      afterHours: record.obligatedHoursTarget,
    },
    ipAddress,
  });

  return record;
}
