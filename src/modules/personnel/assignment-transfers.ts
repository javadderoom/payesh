import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { assignments, orgUnits } from "@/core/db/schema";
import {
  ConflictError,
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import {
  resolveAssignmentRoleSpec,
  validateAssignmentHoursAndDates,
} from "./assignment-shared";
import { parseOrThrow } from "./internal";

const promoteDraftsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid("شناسه ابلاغ نامعتبر است."),
        decreeNumber: z.string().trim().max(64).optional().nullable(),
      })
    )
    .min(1, "حداقل یک پیش‌نویس برای نهایی‌سازی انتخاب کنید.")
    .max(200),
});

/** Atomically promote one or more draft assignments to active status. */
export async function promoteDraftAssignments(
  actor: SessionUser | null | undefined,
  input: z.input<typeof promoteDraftsSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(promoteDraftsSchema, input);

  const uniqueMap = new Map<string, string | null | undefined>();
  for (const item of data.items) {
    uniqueMap.set(item.id, item.decreeNumber);
  }
  const ids = Array.from(uniqueMap.keys());

  return withAudit(
    async (tx) => {
      const rows = await tx
        .select()
        .from(assignments)
        .where(and(inArray(assignments.id, ids), isNull(assignments.deletedAt)))
        .for("update");

      if (rows.length !== ids.length) {
        throw new NotFoundError("یک یا چند پیش‌نویس انتخاب‌شده یافت نشد.");
      }
      const nonDraft = rows.find((row) => row.status !== "draft");
      if (nonDraft) {
        throw new ConflictError(
          "فقط ابلاغ‌های با وضعیت «پیش‌نویس» قابل نهایی‌سازی هستند."
        );
      }

      const now = new Date();
      const updatedRows = [];
      for (const row of rows) {
        const extra = (row.extraData ?? null) as Record<string, unknown> | null;
        const transferSourceId =
          typeof extra?.transferFromAssignmentId === "string"
            ? extra.transferFromAssignmentId
            : null;
        if (transferSourceId) {
          const [source] = await tx
            .select()
            .from(assignments)
            .where(
              and(
                eq(assignments.id, transferSourceId),
                isNull(assignments.deletedAt)
              )
            )
            .for("update")
            .limit(1);
          if (!source) {
            throw new ConflictError(
              "ابلاغ مبدأ این پیش‌نویس انتقال دیگر وجود ندارد؛ پیش‌نویس را بررسی یا حذف کنید."
            );
          }
          if (source.status !== "active") {
            throw new ConflictError(
              "ابلاغ مبدأ این پیش‌نویس انتقال دیگر فعال نیست؛ نمی‌توان انتقال را نهایی کرد."
            );
          }
          if (
            source.personnelId !== row.personnelId ||
            source.academicYearId !== row.academicYearId
          ) {
            throw new ConflictError(
              "ابلاغ مبدأ متعلق به همین پرسنل یا سال تحصیلی نیست؛ انتقال قابل نهایی‌سازی نیست."
            );
          }
          const movedHours = Number(row.obligatedHours);
          const sourceObligated = Number(source.obligatedHours);
          const sourceNonObligated = Number(source.nonObligatedHours);
          if (movedHours > sourceObligated) {
            throw new ConflictError(
              `ساعت باقی‌مانده در ابلاغ مبدأ (${sourceObligated}) کمتر از ساعت انتقال پیش‌نویس (${movedHours}) است.`
            );
          }
          const remainingObligated = Math.max(
            0,
            Math.round((sourceObligated - movedHours) * 100) / 100
          );
          const depletedStatus =
            extra?.sourceDepletedStatus === "ended" ? "ended" : "transferred";
          const nextSourceStatus =
            remainingObligated === 0 && sourceNonObligated === 0
              ? depletedStatus
              : source.status;

          await tx
            .update(assignments)
            .set({
              obligatedHours: remainingObligated.toFixed(2),
              status: nextSourceStatus,
              sourceMeta: markManualOverrides(source.sourceMeta, [
                "obligatedHours",
                ...(nextSourceStatus !== source.status ? ["status"] : []),
              ]),
              updatedAt: now,
              updatedBy: actor.id,
            })
            .where(eq(assignments.id, source.id));
        }

        const nextDecreeRaw = uniqueMap.get(row.id);
        const changedFields = ["status"];
        const decreePatch: { decreeNumber?: string | null } = {};
        if (nextDecreeRaw !== undefined) {
          const normalized = nextDecreeRaw ? nextDecreeRaw.trim() || null : null;
          if (normalized !== row.decreeNumber) {
            decreePatch.decreeNumber = normalized;
            changedFields.push("decreeNumber");
          }
        }
        const cleanedExtra = extra
          ? Object.fromEntries(
              Object.entries(extra).filter(
                ([k]) =>
                  k !== "transferFromAssignmentId" &&
                  k !== "transferFromOrgUnitId" &&
                  k !== "sourceDepletedStatus"
              )
            )
          : null;
        const [saved] = await tx
          .update(assignments)
          .set({
            status: "active",
            ...decreePatch,
            ...(transferSourceId
              ? {
                  extraData:
                    cleanedExtra && Object.keys(cleanedExtra).length > 0
                      ? cleanedExtra
                      : null,
                }
              : {}),
            sourceMeta: markManualOverrides(row.sourceMeta, changedFields),
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(assignments.id, row.id))
          .returning();
        updatedRows.push(saved);
      }
      return updatedRows;
    },
    (updatedRows) => ({
      actorId: actor.id,
      action: "assignment.promote",
      module: "personnel",
      metadata: {
        count: updatedRows.length,
        ids: updatedRows.map((row) => row.id),
      },
      ipAddress,
    })
  );
}

const transferAssignmentSchema = z.object({
  sourceAssignmentId: z.string().uuid("شناسه ابلاغ مبدأ نامعتبر است."),
  targetOrgUnitId: z.string().uuid("واحد سازمانی مقصد نامعتبر است."),
  roleType: z.enum([
    "principal",
    "vice_principal",
    "teacher",
    "counselor",
    "parvareshi_trainer",
    "admin_staff",
    "other",
  ]),
  positionId: z.string().uuid().optional().nullable(),
  teachingDisciplineId: z.string().uuid().optional().nullable(),
  obligatedHours: z.coerce.number().min(0).max(80),
  nonObligatedHours: z.coerce.number().min(0).max(80).optional().default(0),
  targetStatus: z.enum(["active", "draft"]).default("draft"),
  sourceDepletedStatus: z.enum(["transferred", "ended"]).default("transferred"),
  decreeNumber: z.string().trim().max(64).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

/**
 * Atomically move hours from an existing source assignment (e.g. a pool unit)
 * to a target school/unit. If source hours drop to zero, mark the source row
 * as transferred/ended instead of deleting it.
 */
export async function transferOrMoveAssignment(
  actor: SessionUser | null | undefined,
  input: z.input<typeof transferAssignmentSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "personnel:edit");
  const data = parseOrThrow(transferAssignmentSchema, input);

  validateAssignmentHoursAndDates({
    obligatedHours: data.obligatedHours,
    nonObligatedHours: data.nonObligatedHours,
  });

  if (data.obligatedHours <= 0) {
    throw new ValidationError("برای انتقال از ابلاغ مبدأ، ساعت موظف باید بیشتر از صفر باشد.");
  }

  return withAudit(
    async (tx) => {
      const [source] = await tx
        .select()
        .from(assignments)
        .where(
          and(
            eq(assignments.id, data.sourceAssignmentId),
            isNull(assignments.deletedAt)
          )
        )
        .for("update")
        .limit(1);
      if (!source) {
        throw new NotFoundError("ابلاغ مبدأ یافت نشد.");
      }
      if (source.status !== "active" && source.status !== "draft") {
        throw new ConflictError("فقط ابلاغ فعال یا پیش‌نویس قابل انتقال است.");
      }
      if (source.orgUnitId === data.targetOrgUnitId) {
        throw new ValidationError("واحد مقصد نمی‌تواند با واحد مبدأ یکسان باشد.");
      }
      const sourceExtra = (source.extraData ?? null) as Record<string, unknown> | null;
      if (
        source.status === "draft" &&
        typeof sourceExtra?.transferFromAssignmentId === "string"
      ) {
        throw new ConflictError(
          "این پیش‌نویس حاصل یک انتقال معوق است؛ ابتدا آن را نهایی یا حذف کنید یا انتقال را مستقیم از ابلاغ مبدأ انجام دهید."
        );
      }

      const sourceObligated = Number(source.obligatedHours);
      const sourceNonObligated = Number(source.nonObligatedHours);
      const deferSourceDecrement =
        data.targetStatus === "draft" && source.status === "active";

      let reservedDraftHours = 0;
      if (deferSourceDecrement) {
        const pendingDrafts = await tx
          .select({
            obligatedHours: assignments.obligatedHours,
            extraData: assignments.extraData,
          })
          .from(assignments)
          .where(
            and(
              eq(assignments.academicYearId, source.academicYearId),
              eq(assignments.personnelId, source.personnelId),
              eq(assignments.status, "draft"),
              isNull(assignments.deletedAt)
            )
          );
        for (const d of pendingDrafts) {
          const ext = d.extraData as Record<string, unknown> | null;
          if (ext?.transferFromAssignmentId === source.id) {
            reservedDraftHours += Number(d.obligatedHours);
          }
        }
      }

      if (reservedDraftHours + data.obligatedHours > sourceObligated) {
        const availableToMove = Math.max(
          0,
          Math.round((sourceObligated - reservedDraftHours) * 100) / 100
        );
        throw new ValidationError(
          `ساعت قابل انتقال از ابلاغ مبدأ (${availableToMove}) کمتر از ساعت درخواستی (${data.obligatedHours}) است.`
        );
      }

      const [targetUnit] = await tx
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(
          and(eq(orgUnits.id, data.targetOrgUnitId), isNull(orgUnits.deletedAt))
        )
        .limit(1);
      if (!targetUnit) {
        throw new NotFoundError("واحد سازمانی مقصد یافت نشد.");
      }

      const roleSpec = await resolveAssignmentRoleSpec(tx, {
        roleType: data.roleType,
        positionId: data.positionId,
        teachingDisciplineId: data.teachingDisciplineId,
      });

      const now = new Date();
      let updatedSource = source;
      if (!deferSourceDecrement) {
        const remainingObligated = Math.max(
          0,
          Math.round((sourceObligated - data.obligatedHours) * 100) / 100
        );
        const nextSourceStatus =
          remainingObligated === 0 && sourceNonObligated === 0
            ? data.sourceDepletedStatus
            : source.status;

        const [savedSource] = await tx
          .update(assignments)
          .set({
            obligatedHours: remainingObligated.toFixed(2),
            status: nextSourceStatus,
            sourceMeta: markManualOverrides(source.sourceMeta, [
              "obligatedHours",
              ...(nextSourceStatus !== source.status ? ["status"] : []),
            ]),
            updatedAt: now,
            updatedBy: actor.id,
          })
          .where(eq(assignments.id, source.id))
          .returning();
        updatedSource = savedSource;
      }

      const [createdTarget] = await tx
        .insert(assignments)
        .values({
          academicYearId: source.academicYearId,
          personnelId: source.personnelId,
          orgUnitId: data.targetOrgUnitId,
          roleType: roleSpec.roleType,
          positionId: roleSpec.positionId,
          teachingDisciplineId: roleSpec.teachingDisciplineId,
          decreeNumber: data.decreeNumber ?? null,
          obligatedHours: data.obligatedHours.toFixed(2),
          nonObligatedHours: data.nonObligatedHours.toFixed(2),
          status: data.targetStatus,
          notes: data.notes ?? null,
          extraData: deferSourceDecrement
            ? {
                transferFromAssignmentId: source.id,
                transferFromOrgUnitId: source.orgUnitId,
                sourceDepletedStatus: data.sourceDepletedStatus,
              }
            : null,
          sourceMeta: markManualOverrides(null, [
            "orgUnitId",
            "roleType",
            "obligatedHours",
            "status",
          ]),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();

      return { source: updatedSource, target: createdTarget };
    },
    ({ source, target }) => ({
      actorId: actor.id,
      action: "assignment.transfer",
      module: "personnel",
      entityId: target.id,
      metadata: {
        sourceAssignmentId: source.id,
        sourceOrgUnitId: source.orgUnitId,
        targetOrgUnitId: target.orgUnitId,
        sourceRemainingObligatedHours: source.obligatedHours,
        sourceStatus: source.status,
        movedObligatedHours: target.obligatedHours,
        targetNonObligatedHours: target.nonObligatedHours,
        targetStatus: target.status,
      },
      ipAddress,
    })
  );
}
