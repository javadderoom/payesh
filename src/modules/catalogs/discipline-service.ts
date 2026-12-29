import { and, asc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { teachingDisciplines } from "@/core/db/schema";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
} from "@/core/rbac/permissions";
import { assertUuid, parseOrThrow } from "./internal";

const createDisciplineSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .transform((v) => normalizeDigits(v).toUpperCase()),
  name: z.string().trim().min(1).max(120).transform(normalizePersianText),
  aliases: z
    .array(z.string().trim().min(1).max(120).transform(normalizePersianText))
    .optional()
    .default([]),
});

const updateDisciplineSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .transform(normalizePersianText)
    .optional(),
  aliases: z
    .array(z.string().trim().min(1).max(120).transform(normalizePersianText))
    .optional(),
  isActive: z.boolean().optional(),
});

export async function listTeachingDisciplines(
  actor: SessionUser | null | undefined,
  includeInactive = false
) {
  requireAuthenticated(actor);
  if (includeInactive) {
    return db
      .select()
      .from(teachingDisciplines)
      .orderBy(asc(teachingDisciplines.name));
  }
  return db
    .select()
    .from(teachingDisciplines)
    .where(eq(teachingDisciplines.isActive, true))
    .orderBy(asc(teachingDisciplines.name));
}

export async function createTeachingDiscipline(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createDisciplineSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  const data = parseOrThrow(createDisciplineSchema, input);

  const existing = await db
    .select({ id: teachingDisciplines.id })
    .from(teachingDisciplines)
    .where(eq(teachingDisciplines.code, data.code))
    .limit(1);
  if (existing.length > 0) {
    throw new ConflictError("رشته تدریس با این کد قبلاً ثبت شده است.");
  }

  const uniqueAliases = Array.from(new Set(data.aliases));

  const [created] = await db
    .insert(teachingDisciplines)
    .values({
      code: data.code,
      name: data.name,
      aliases: uniqueAliases,
      isActive: true,
    })
    .returning()
    .catch((err) =>
      rethrowUniqueConflict(err, "رشته تدریس با این کد قبلاً ثبت شده است.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.discipline.create",
    module: "catalogs",
    entityId: created.id,
    metadata: { code: created.code, name: created.name },
    ipAddress,
  });

  return created;
}

export async function updateTeachingDiscipline(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updateDisciplineSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  assertUuid(id, "شناسه رشته تدریس نامعتبر است.");
  const data = parseOrThrow(updateDisciplineSchema, input);

  const [existing] = await db
    .select()
    .from(teachingDisciplines)
    .where(eq(teachingDisciplines.id, id))
    .limit(1);
  if (!existing) {
    throw new NotFoundError("رشته تدریس یافت نشد.");
  }

  const [updated] = await db
    .update(teachingDisciplines)
    .set({
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.aliases !== undefined
        ? { aliases: Array.from(new Set(data.aliases)) }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    })
    .where(eq(teachingDisciplines.id, id))
    .returning();

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.discipline.update",
    module: "catalogs",
    entityId: updated.id,
    metadata: {
      before: { name: existing.name, isActive: existing.isActive },
      after: { name: updated.name, isActive: updated.isActive },
    },
    ipAddress,
  });

  return updated;
}

/** Resolve a teaching discipline by normalized name or alias directly in PostgreSQL. */
export async function resolveDisciplineByNameOrAlias(rawName: string) {
  const normalized = normalizePersianText(rawName);
  if (!normalized) return null;

  const rows = await db
    .select()
    .from(teachingDisciplines)
    .where(
      and(
        eq(teachingDisciplines.isActive, true),
        or(
          eq(teachingDisciplines.name, normalized),
          sql`${teachingDisciplines.aliases} @> ARRAY[${normalized}]::text[]`
        )
      )
    )
    .limit(1);

  return rows[0] ?? null;
}
