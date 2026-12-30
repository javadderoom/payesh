import { isNull } from "drizzle-orm";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { catalogItems, orgUnits, personnel } from "@/core/db/schema";
import { normalizePersianText } from "@/core/normalization";
import { requirePermission } from "@/core/rbac/permissions";
import type { CatalogCategoryKey } from "./categories";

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

  const loadedSources: Array<Array<{ value: string | null }>> = [];
  const CHUNK_SIZE = 4;
  for (let i = 0; i < SYNC_SOURCES.length; i += CHUNK_SIZE) {
    const batch = SYNC_SOURCES.slice(i, i + CHUNK_SIZE);
    const batchResults = await Promise.all(batch.map((source) => source.load()));
    loadedSources.push(...batchResults);
  }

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
