// Idempotently seeds default catalog_items and syncs distinct domain values from existing records.
// Usage: npx tsx scripts/seed-catalog-items.ts
import { db } from "../src/core/db";
import { catalogItems } from "../src/core/db/schema";
import { DEFAULT_CATALOG_ITEMS } from "../src/modules/catalogs/categories";
import { syncCatalogItemsFromExistingRecords } from "../src/modules/catalogs/service";

try {
  process.loadEnvFile?.(".env");
} catch {
  // DATABASE_URL may already be set in the environment
}

const systemActor = {
  id: "00000000-0000-0000-0000-000000000000",
  username: "system",
  nationalCode: "0000000000",
  mobile: "09000000000",
  fullName: "سیستم",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: ["admin:manage_catalogs" as const],
};

async function main() {
  for (const item of DEFAULT_CATALOG_ITEMS) {
    await db
      .insert(catalogItems)
      .values({
        category: item.category,
        code: item.code,
        label: item.label,
        sortOrder: item.sortOrder,
        isSystem: item.isSystem ?? false,
        isActive: true,
      })
      .onConflictDoNothing({ target: [catalogItems.category, catalogItems.code] });
  }
  const { insertedCount } = await syncCatalogItemsFromExistingRecords(
    systemActor,
    "127.0.0.1"
  );
  console.log(`Seeded defaults (${DEFAULT_CATALOG_ITEMS.length}) and synced ${insertedCount} values from existing records.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
