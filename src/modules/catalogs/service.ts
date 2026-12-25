import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import {
  academicYears,
  catalogItems,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
} from "@/core/db/schema";
import {
  CATALOG_CATEGORY_KEYS,
  type CatalogCategoryKey,
  getCatalogCategoryMeta,
} from "./categories";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";
import { ROLE_TYPES } from "@/core/domain-constants";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";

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

function assertUuid(id: string, message: string): void {
  if (!z.string().uuid().safeParse(id).success) {
    throw new ValidationError(message);
  }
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

const createCatalogItemSchema = z.object({
  category: z.enum(CATALOG_CATEGORY_KEYS),
  code: z
    .string()
    .trim()
    .min(1, "کد / مقدار آیتم الزامی است.")
    .max(120)
    .transform(normalizePersianText),
  label: z
    .string()
    .trim()
    .min(1, "عنوان نمایشی الزامی است.")
    .max(160)
    .transform(normalizePersianText),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional().default(0),
});

const updateCatalogItemSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "عنوان نمایشی الزامی است.")
    .max(160)
    .transform(normalizePersianText)
    .optional(),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
  isActive: z.boolean().optional(),
});

/** List generic catalog lookup items (optionally filtered by category). */
export async function listCatalogItems(
  actor: SessionUser | null | undefined,
  options: { category?: CatalogCategoryKey; includeInactive?: boolean } = {}
) {
  requireAuthenticated(actor);
  const conditions = [];
  if (options.category) {
    conditions.push(eq(catalogItems.category, options.category));
  }
  if (!options.includeInactive) {
    conditions.push(eq(catalogItems.isActive, true));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  return db
    .select()
    .from(catalogItems)
    .where(whereClause)
    .orderBy(
      asc(catalogItems.category),
      asc(catalogItems.sortOrder),
      asc(catalogItems.label)
    );
}

export type CatalogOption = { value: string; label: string };

/** Fetch active options for multiple catalog categories in one query. */
export async function listCatalogOptionsByCategories<
  const K extends CatalogCategoryKey,
>(
  actor: SessionUser | null | undefined,
  categories: readonly K[]
): Promise<Record<K, CatalogOption[]>> {
  requireAuthenticated(actor);
  const result = {} as Record<K, CatalogOption[]>;
  for (const cat of categories) {
    result[cat] = [];
  }
  if (categories.length === 0) return result;

  const rows = await db
    .select({
      category: catalogItems.category,
      code: catalogItems.code,
      label: catalogItems.label,
    })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.isActive, true),
        inArray(catalogItems.category, [...categories])
      )
    )
    .orderBy(
      asc(catalogItems.category),
      asc(catalogItems.sortOrder),
      asc(catalogItems.label)
    );

  for (const row of rows) {
    const key = row.category as K;
    if (result[key]) {
      result[key].push({ value: row.code, label: row.label });
    }
  }

  return result;
}

/** Create a new editable lookup item inside a catalog category. */
export async function createCatalogItem(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createCatalogItemSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  const data = parseOrThrow(createCatalogItemSchema, input);
  const meta = getCatalogCategoryMeta(data.category);
  if (meta?.lockCode) {
    throw new ValidationError(
      "افزودن کد جدید برای این دسته‌بندی سیستمی مجاز نیست؛ فقط برچسب موارد موجود قابل ویرایش است."
    );
  }

  const existing = await db
    .select({ id: catalogItems.id })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.category, data.category),
        eq(catalogItems.code, data.code)
      )
    )
    .limit(1);
  if (existing.length > 0) {
    throw new ConflictError("این مقدار قبلاً در این دسته‌بندی ثبت شده است.");
  }

  const [created] = await db
    .insert(catalogItems)
    .values({
      category: data.category,
      code: data.code,
      label: data.label,
      sortOrder: data.sortOrder,
      isActive: true,
      isSystem: false,
    })
    .returning()
    .catch((err) =>
      rethrowUniqueConflict(err, "این مقدار قبلاً در این دسته‌بندی ثبت شده است.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.item.create",
    module: "catalogs",
    entityId: created.id,
    metadata: {
      category: created.category,
      code: created.code,
      label: created.label,
    },
    ipAddress,
  });

  return created;
}

/** Update label, sort order, or active status of a catalog lookup item. */
export async function updateCatalogItem(
  actor: SessionUser | null | undefined,
  id: string,
  input: z.input<typeof updateCatalogItemSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_catalogs");
  assertUuid(id, "شناسه آیتم کاتالوگ نامعتبر است.");
  const data = parseOrThrow(updateCatalogItemSchema, input);

  const [existing] = await db
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.id, id))
    .limit(1);
  if (!existing) {
    throw new NotFoundError("آیتم کاتالوگ یافت نشد.");
  }
  if (existing.isSystem && data.isActive === false) {
    throw new ValidationError("امکان غیرفعال‌سازی آیتم سیستمی وجود ندارد.");
  }

  const [updated] = await db
    .update(catalogItems)
    .set({
      ...(data.label !== undefined ? { label: data.label } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(catalogItems.id, id))
    .returning();

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.item.update",
    module: "catalogs",
    entityId: updated.id,
    metadata: {
      category: updated.category,
      code: updated.code,
      before: {
        label: existing.label,
        sortOrder: existing.sortOrder,
        isActive: existing.isActive,
      },
      after: {
        label: updated.label,
        sortOrder: updated.sortOrder,
        isActive: updated.isActive,
      },
    },
    ipAddress,
  });

  return updated;
}

const SYNC_SOURCES: ReadonlyArray<{
  category: CatalogCategoryKey;
  load: () => Promise<Array<{ value: string | null }>>;
}> = [
  {
    category: "governance_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.governanceType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "gender_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.genderType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "location_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.locationType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "education_level",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.educationLevel })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "modality",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.modality })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "sub_modality",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.subModality })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "activity_status",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.activityStatus })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "shift_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.shiftType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "sub_shift_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.subShiftType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "annex_status",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.annexStatus })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "complex_type",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.complexType })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "unit_subtype",
    load: () =>
      db
        .selectDistinct({ value: orgUnits.unitSubtype })
        .from(orgUnits)
        .where(isNull(orgUnits.deletedAt)),
  },
  {
    category: "person_gender",
    load: () =>
      db
        .selectDistinct({ value: personnel.gender })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "employment_status",
    load: () =>
      db
        .selectDistinct({ value: personnel.employmentStatus })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "employment_type",
    load: () =>
      db
        .selectDistinct({ value: personnel.employmentType })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "degree",
    load: () =>
      db
        .selectDistinct({ value: personnel.degree })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "current_status",
    load: () =>
      db
        .selectDistinct({ value: personnel.currentStatus })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "employment_state",
    load: () =>
      db
        .selectDistinct({ value: personnel.employmentState })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "payroll_status",
    load: () =>
      db
        .selectDistinct({ value: personnel.payrollStatus })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "occupational_category",
    load: () =>
      db
        .selectDistinct({ value: personnel.occupationalCategory })
        .from(personnel)
        .where(isNull(personnel.deletedAt)),
  },
  {
    category: "job_family",
    load: async () => {
      const [a, b, c] = await Promise.all([
        db
          .selectDistinct({ value: personnel.primaryJobFamily })
          .from(personnel)
          .where(isNull(personnel.deletedAt)),
        db
          .selectDistinct({ value: personnel.currentJobFamily })
          .from(personnel)
          .where(isNull(personnel.deletedAt)),
        db
          .selectDistinct({ value: personnel.teachingJobFamily })
          .from(personnel)
          .where(isNull(personnel.deletedAt)),
      ]);
      return [...a, ...b, ...c];
    },
  },
  {
    category: "post_title",
    load: async () => {
      const [a, b] = await Promise.all([
        db
          .selectDistinct({ value: personnel.primaryPostTitle })
          .from(personnel)
          .where(isNull(personnel.deletedAt)),
        db
          .selectDistinct({ value: personnel.educationalPostTitle })
          .from(personnel)
          .where(isNull(personnel.deletedAt)),
      ]);
      return [...a, ...b];
    },
  },
];

/** Pull distinct non-empty domain values from existing org_units and personnel rows into catalog_items. */
export async function syncCatalogItemsFromExistingRecords(
  actor: SessionUser | null | undefined,
  ipAddress?: string
): Promise<{ insertedCount: number }> {
  requirePermission(actor, "admin:manage_catalogs");

  const existingRows = await db
    .select({ category: catalogItems.category, code: catalogItems.code })
    .from(catalogItems);
  const existingKeys = new Set(
    existingRows.map((row) => `${row.category}::${row.code}`)
  );

  const toInsert: Array<{
    category: string;
    code: string;
    label: string;
    sortOrder: number;
    isActive: boolean;
    isSystem: boolean;
  }> = [];

  const loadedSources = await Promise.all(
    SYNC_SOURCES.map((source) => source.load())
  );

  for (let index = 0; index < SYNC_SOURCES.length; index += 1) {
    const source = SYNC_SOURCES[index];
    const rows = loadedSources[index];
    const values = Array.from(
      new Set(
        rows
          .map((row) => (row.value ? normalizePersianText(row.value) : ""))
          .filter((val) => val.length > 0 && val.length <= 120)
      )
    ).sort((a, b) => a.localeCompare(b, "fa"));

    let order = 100;
    for (const val of values) {
      const key = `${source.category}::${val}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        toInsert.push({
          category: source.category,
          code: val,
          label: val,
          sortOrder: order++,
          isActive: true,
          isSystem: false,
        });
      }
    }
  }

  let insertedCount = 0;
  if (toInsert.length > 0) {
    const inserted = await db
      .insert(catalogItems)
      .values(toInsert)
      .onConflictDoNothing({
        target: [catalogItems.category, catalogItems.code],
      })
      .returning({ id: catalogItems.id });
    insertedCount = inserted.length;
  }

  await logAuditEvent({
    actorId: actor.id,
    action: "catalog.item.sync",
    module: "catalogs",
    metadata: { insertedCount },
    ipAddress,
  });

  return { insertedCount };
}
