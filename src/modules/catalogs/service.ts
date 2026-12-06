import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import {
  academicYears,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";

const ROLE_TYPES = [
  "principal",
  "vice_principal",
  "teacher",
  "counselor",
  "parvareshi_trainer",
  "admin_staff",
  "other",
] as const;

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

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(res.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  }
  return res.data;
}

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
