import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { catalogItems } from "@/core/db/schema";
import { normalizePersianText } from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  requireAuthenticated,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  CATALOG_CATEGORY_KEYS,
  getCatalogCategoryMeta,
  type CatalogCategoryKey,
} from "./categories";
import { assertUuid, parseOrThrow } from "./internal";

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
