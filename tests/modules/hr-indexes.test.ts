import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import { academicYears, hrIndexes, users } from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { ForbiddenError } from "@/core/rbac/permissions";
import {
  deleteHrIndex,
  importHrIndexes,
  listHrIndexes,
  updateHrIndex,
  upsertHrIndex,
} from "@/modules/hr-indexes/service";

describe("hr-indexes DB service", () => {
  const createdUserIds: string[] = [];
  const createdIndexIds: string[] = [];
  let editor: SessionUser;
  let viewer: SessionUser;
  let denied: SessionUser;
  let yearId: string;
  let districtCode: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();
    const unique = Math.floor(100000 + Math.random() * 900000);
    districtCode = `TST${unique}`;

    const [u] = await db
      .insert(users)
      .values({
        username: `hr_idx_spec_${unique}`,
        nationalCode: `93${unique}11`,
        mobile: `09133${unique}`,
        fullName: "کاربر تست شاخص",
        passwordHash: await hashPassword("Pass#123456"),
        isActive: true,
      })
      .returning();
    createdUserIds.push(u.id);

    editor = {
      id: u.id,
      username: u.username,
      nationalCode: u.nationalCode,
      mobile: u.mobile,
      fullName: u.fullName,
      mustChangePassword: false,
      roleKeys: ["hr_specialist"],
      permissions: ["reports:view", "reports:export", "org_units:view", "org_units:edit"],
    };
    viewer = {
      ...editor,
      permissions: ["reports:view", "org_units:view"],
    };
    denied = {
      ...editor,
      permissions: ["personnel:view"],
    };

    const [year] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.isCurrent, true))
      .limit(1);
    yearId = year.id;
  });

  afterAll(async () => {
    if (createdIndexIds.length > 0) {
      await db.delete(hrIndexes).where(inArray(hrIndexes.id, createdIndexIds));
    }
    await db.delete(hrIndexes).where(eq(hrIndexes.districtCode, districtCode));
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("supports upsert, import preserving zero rows, update, delete, and RBAC checks", async () => {
    await expect(listHrIndexes(denied, { academicYearId: yearId })).rejects.toThrow(
      ForbiddenError
    );
    await expect(
      upsertHrIndex(viewer, {
        academicYearId: yearId,
        districtCode,
        title: "تست غیرمجاز",
        allocatedValue: 1,
        usedValue: 0,
        changeRequestValue: 0,
      })
    ).rejects.toThrow(ForbiddenError);

    const created = await upsertHrIndex(
      editor,
      {
        academicYearId: yearId,
        rowNumber: 1,
        districtCode,
        districtName: "آزمایشی",
        title: "مشاور مدارس (نفر)",
        unit: "person",
        allocatedValue: 8,
        usedValue: 7,
        changeRequestValue: 0,
        linkedRoleTypes: ["counselor"],
        effectiveRatio: 80,
        quotaScope: "all",
      },
      "127.0.0.1"
    );
    createdIndexIds.push(created.id);
    expect(created.remainingValue).toBe(1);
    expect(created.status).toBe("available");
    expect(created.linkedRoleTypes).toEqual(["counselor"]);
    expect(created.effectiveRatio).toBe(80);
    expect(created.quotaScope).toBe("all");

    const imported = await importHrIndexes(
      editor,
      {
        academicYearId: yearId,
        rows: [
          {
            rowNumber: 1,
            districtCode,
            districtName: "آزمایشی",
            title: "مشاور مدارس (نفر)",
            unit: "person",
            allocatedValue: 10,
            usedValue: 7,
            changeRequestValue: 2,
            notes: null,
          },
          {
            rowNumber: 2,
            districtCode,
            districtName: "آزمایشی",
            title: "کلاس تجمیعی (ساعت)",
            unit: "hour",
            allocatedValue: 0,
            usedValue: 0,
            changeRequestValue: 0,
            notes: null,
          },
        ],
      },
      "127.0.0.1"
    );
    expect(imported).toEqual({ inserted: 1, updated: 1, total: 2 });

    const listed = await listHrIndexes(viewer, { academicYearId: yearId });
    const ours = listed.rows.filter((r) => r.districtCode === districtCode);
    expect(ours).toHaveLength(2);
    // Re-importing numeric values from HRM MUST preserve manual link/ratio settings.
    expect(ours[0]).toMatchObject({
      title: "مشاور مدارس (نفر)",
      allocatedValue: 10,
      remainingValue: 3,
      changeRequestValue: 2,
      linkedRoleTypes: ["counselor"],
      effectiveRatio: 80,
      quotaScope: "all",
    });
    expect(ours[1]).toMatchObject({
      title: "کلاس تجمیعی (ساعت)",
      allocatedValue: 0,
      usedValue: 0,
      status: "zero",
    });

    const updated = await updateHrIndex(
      editor,
      ours[1].id,
      {
        rowNumber: 2,
        districtCode,
        districtName: "آزمایشی",
        title: "کلاس تجمیعی (ساعت)",
        unit: "hour",
        allocatedValue: 6,
        usedValue: 8,
        changeRequestValue: 2,
        notes: "تغییر وضعیت از صفر به غیرصفر",
      },
      "127.0.0.1"
    );
    expect(updated.remainingValue).toBe(-2);
    expect(updated.status).toBe("exceeded");

    await deleteHrIndex(editor, ours[1].id, "127.0.0.1");
    const afterDelete = await listHrIndexes(viewer, { academicYearId: yearId });
    expect(afterDelete.rows.filter((r) => r.districtCode === districtCode)).toHaveLength(1);
  });
});
