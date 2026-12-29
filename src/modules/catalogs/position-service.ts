import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { positionCatalog } from "@/core/db/schema";
import { ROLE_TYPES } from "@/core/domain-constants";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
} from "@/core/rbac/permissions";
import { assertUuid, parseOrThrow } from "./internal";

const createPositionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(48)
    .transform((v) => normalizeDigits(v).toLowerCase()),
  title: z.string().trim().min(2).max(120).transform(normalizePersianText),
  roleType: z.enum(ROLE_TYPES),
  defaultObligatedHours: z.coerce.number().min(0).max(60),
  requiresDiscipline: z.boolean().default(false),
});

const updatePositionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .transform(normalizePersianText)
    .optional(),
  roleType: z.enum(ROLE_TYPES).optional(),
  defaultObligatedHours: z.coerce.number().min(0).max(60).optional(),
  requiresDiscipline: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function listPositions(
  actor: SessionUser | null | undefined,
  includeInactive = false
) {
  requireAuthenticated(actor);
  if (includeInactive) {
    return db
      .select()
      .from(positionCatalog)
      .orderBy(asc(positionCatalog.title));
  }
  return db
    .select()
    .from(positionCatalog)
    .where(eq(positionCatalog.isActive, true))
    .orderBy(asc(positionCatalog.title));
}

export async function createPosition(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createPositionSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  const data = parseOrThrow(createPositionSchema, input);

  const existing = await db
    .select({ id: positionCatalog.id })
    .from(positionCatalog)
    .where(eq(positionCatalog.code, data.code))
    .limit(1);
  if (existing.length > 0) {
    throw new ConflictError("سمتی با این کد قبلاً ثبت شده است.");
  }

  const [created] = await db
    .insert(positionCatalog)
    .values({
      code: data.code,
      title: data.title,
      roleType: data.roleType,
      defaultObligatedHours: data.defaultObligatedHours.toFixed(2),
      requiresDiscipline: data.requiresDiscipline,
      isActive: true,
    })
    .returning()
    .catch((err) =>
      rethrowUniqueConflict(err, "سمتی با این کد قبلاً ثبت شده است.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.position.create",
    module: "catalogs",
    entityId: created.id,
    metadata: {
      code: created.code,
      title: created.title,
      defaultObligatedHours: created.defaultObligatedHours,
    },
    ipAddress,
  });

  return created;
}

export async function updatePosition(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updatePositionSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  assertUuid(id, "شناسه سمت نامعتبر است.");
  const data = parseOrThrow(updatePositionSchema, input);

  const [existing] = await db
    .select()
    .from(positionCatalog)
    .where(eq(positionCatalog.id, id))
    .limit(1);
  if (!existing) {
    throw new NotFoundError("سمت مورد نظر یافت نشد.");
  }

  const [updated] = await db
    .update(positionCatalog)
    .set({
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.roleType !== undefined ? { roleType: data.roleType } : {}),
      ...(data.defaultObligatedHours !== undefined
        ? { defaultObligatedHours: data.defaultObligatedHours.toFixed(2) }
        : {}),
      ...(data.requiresDiscipline !== undefined
        ? { requiresDiscipline: data.requiresDiscipline }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(positionCatalog.id, id))
    .returning();

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.position.update",
    module: "catalogs",
    entityId: updated.id,
    metadata: {
      before: {
        title: existing.title,
        defaultObligatedHours: existing.defaultObligatedHours,
        isActive: existing.isActive,
      },
      after: {
        title: updated.title,
        defaultObligatedHours: updated.defaultObligatedHours,
        isActive: updated.isActive,
      },
    },
    ipAddress,
  });

  return updated;
}
