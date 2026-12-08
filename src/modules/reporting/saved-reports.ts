import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { savedReports } from "@/core/db/schema";
import { normalizePersianText } from "@/core/normalization";
import {
  ForbiddenError,
  hasPermission,
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import { getPermittedDatasets, REPORT_DATASETS } from "./datasets";
import { type ReportQuerySpec, validateReportSpec } from "./query-engine";

const saveReportSchema = z.object({
  id: z.string().uuid("شناسه گزارش ذخیره‌شده نامعتبر است.").optional(),
  title: z
    .string()
    .trim()
    .min(2, "عنوان گزارش باید حداقل ۲ کاراکتر باشد.")
    .max(160)
    .transform(normalizePersianText),
  description: z
    .string()
    .trim()
    .max(1000)
    .transform(normalizePersianText)
    .optional()
    .nullable(),
  datasetKey: z.enum([
    "org_units",
    "personnel",
    "assignments",
    "school_staffing_balance",
    "personnel_load_balance",
  ]),
  querySpec: z.record(z.string(), z.unknown()),
  isShared: z.boolean().optional().default(false),
  sharedRoleKeys: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

/** List active saved report templates visible to the current user and permitted by dataset RBAC. */
export async function listSavedReports(
  actor: SessionUser | null | undefined
) {
  requirePermission(actor, "reports:view");

  const permittedKeys = new Set(
    getPermittedDatasets(actor).map((d) => d.key)
  );

  const shareCheck =
    actor.roleKeys.length > 0
      ? or(
          sql`cardinality(${savedReports.sharedRoleKeys}) = 0`,
          sql`${savedReports.sharedRoleKeys} && ARRAY[${sql.join(
            actor.roleKeys.map((k) => sql`${k}`),
            sql`, `
          )}]::text[]`
        )
      : sql`cardinality(${savedReports.sharedRoleKeys}) = 0`;

  const rows = await db
    .select()
    .from(savedReports)
    .where(
      and(
        isNull(savedReports.deletedAt),
        or(
          eq(savedReports.ownerId, actor.id),
          and(eq(savedReports.isShared, true), shareCheck)
        )
      )
    )
    .orderBy(desc(savedReports.updatedAt));

  return rows.filter((row) =>
    permittedKeys.has(row.datasetKey as keyof typeof REPORT_DATASETS)
  );
}

/** Create or update a saved report template after validating its allowlisted query spec. */
export async function saveReportTemplate(
  actor: SessionUser | null | undefined,
  input: z.input<typeof saveReportSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "reports:view");

  const parsed = saveReportSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "اطلاعات قالب گزارش نامعتبر است."
    );
  }
  const data = parsed.data;

  const built = validateReportSpec(
    {
      dataset: data.datasetKey,
      ...data.querySpec,
    } as unknown as ReportQuerySpec,
    data.datasetKey
  );
  for (const perm of built.datasetDef.requiredPermissions) {
    if (!hasPermission(actor, perm)) {
      throw new ForbiddenError(
        `شما مجوز لازم برای ذخیره گزارش روی دیتاست «${built.datasetDef.title}» را ندارید.`
      );
    }
  }

  const normalizedSharedRoles = data.isShared
    ? Array.from(new Set(data.sharedRoleKeys))
    : [];

  if (data.id) {
    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(savedReports)
        .where(
          and(eq(savedReports.id, data.id!), isNull(savedReports.deletedAt))
        )
        .for("update")
        .limit(1);

      if (!existing) {
        throw new NotFoundError("قالب گزارش مورد نظر یافت نشد.");
      }
      if (
        existing.ownerId !== actor.id &&
        !hasPermission(actor, "admin:manage_users_roles")
      ) {
        throw new ForbiddenError("شما مجوز ویرایش قالب گزارش کاربر دیگر را ندارید.");
      }

      const [saved] = await tx
        .update(savedReports)
        .set({
          title: data.title,
          description: data.description ?? null,
          datasetKey: data.datasetKey,
          querySpec: built.spec as unknown as Record<string, unknown>,
          isShared: data.isShared,
          sharedRoleKeys: normalizedSharedRoles,
          updatedAt: new Date(),
        })
        .where(eq(savedReports.id, existing.id))
        .returning();

      return saved;
    });

    await logAuditEvent({
      actorId: actor.id,
      action: "saved_report.update",
      module: "reporting",
      entityId: updated.id,
      metadata: { title: updated.title, datasetKey: updated.datasetKey },
      ipAddress,
    });

    return updated;
  }

  const [created] = await db
    .insert(savedReports)
    .values({
      title: data.title,
      description: data.description ?? null,
      datasetKey: data.datasetKey,
      querySpec: built.spec as unknown as Record<string, unknown>,
      isShared: data.isShared,
      sharedRoleKeys: normalizedSharedRoles,
      ownerId: actor.id,
    })
    .returning();

  await logAuditEvent({
    actorId: actor.id,
    action: "saved_report.create",
    module: "reporting",
    entityId: created.id,
    metadata: { title: created.title, datasetKey: created.datasetKey },
    ipAddress,
  });

  return created;
}

/** Soft-delete a saved report template (owner or super admin only). */
export async function deleteSavedReport(
  actor: SessionUser | null | undefined,
  id: string,
  ipAddress?: string
) {
  requirePermission(actor, "reports:view");
  if (!z.string().uuid().safeParse(id).success) {
    throw new ValidationError("شناسه گزارش ذخیره‌شده نامعتبر است.");
  }

  const existing = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(savedReports)
      .where(and(eq(savedReports.id, id), isNull(savedReports.deletedAt)))
      .for("update")
      .limit(1);

    if (!row) {
      throw new NotFoundError("قالب گزارش مورد نظر یافت نشد.");
    }
    if (
      row.ownerId !== actor.id &&
      !hasPermission(actor, "admin:manage_users_roles")
    ) {
      throw new ForbiddenError("شما مجوز حذف قالب گزارش کاربر دیگر را ندارید.");
    }

    const now = new Date();
    await tx
      .update(savedReports)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(savedReports.id, id));

    return row;
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "saved_report.delete",
    module: "reporting",
    entityId: id,
    metadata: { title: existing.title, datasetKey: existing.datasetKey },
    ipAddress,
  });
}
