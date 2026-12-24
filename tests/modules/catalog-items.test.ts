import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { catalogItems } from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  createCatalogItem,
  listCatalogOptionsByCategories,
  setCurrentAcademicYear,
  updateCatalogItem,
  updatePosition,
  updateTeachingDiscipline,
} from "@/modules/catalogs/service";
import { ValidationError } from "@/core/rbac/permissions";

const adminActor = {
  id: "00000000-0000-0000-0000-000000000099",
  username: "catalog_admin_test",
  nationalCode: "0010350837",
  mobile: "09120000099",
  fullName: "مدیر تست کاتالوگ",
  mustChangePassword: false,
  roleKeys: ["super_admin"],
  permissions: ["admin:manage_catalogs" as const],
};

const TEST_CODE = "تست-آیتم-موقت";

describe("catalog_items service", () => {
  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();
  });

  afterAll(async () => {
    await db
      .delete(catalogItems)
      .where(eq(catalogItems.code, TEST_CODE));
  });

  it("creates, updates and lists custom lookup options", async () => {
    const created = await createCatalogItem(adminActor, {
      category: "governance_type",
      code: TEST_CODE,
      label: "برچسب اولیه",
      sortOrder: 99,
    });
    expect(created.label).toBe("برچسب اولیه");

    const updated = await updateCatalogItem(adminActor, created.id, {
      label: "برچسب ویرایش‌شده",
    });
    expect(updated.label).toBe("برچسب ویرایش‌شده");

    const options = await listCatalogOptionsByCategories(adminActor, [
      "governance_type",
      "unit_type",
    ]);
    expect(options.governance_type.some((o) => o.value === TEST_CODE && o.label === "برچسب ویرایش‌شده")).toBe(true);
    expect(options.unit_type.length).toBeGreaterThanOrEqual(2);
  });

  it("blocks creating items in locked system categories", async () => {
    await expect(
      createCatalogItem(adminActor, {
        category: "unit_type",
        code: "custom_type",
        label: "نوع سفارشی",
      })
    ).rejects.toThrow(ValidationError);
  });

  it("rejects malformed UUIDs with ValidationError instead of database errors", async () => {
    await expect(
      updateCatalogItem(adminActor, "not-a-uuid", { label: "برچسب" })
    ).rejects.toThrow(ValidationError);
    await expect(
      updatePosition(adminActor, "not-a-uuid", { title: "سمت" })
    ).rejects.toThrow(ValidationError);
    await expect(
      updateTeachingDiscipline(adminActor, "not-a-uuid", { name: "رشته" })
    ).rejects.toThrow(ValidationError);
    await expect(
      setCurrentAcademicYear(adminActor, "not-a-uuid")
    ).rejects.toThrow(ValidationError);
  });
});
