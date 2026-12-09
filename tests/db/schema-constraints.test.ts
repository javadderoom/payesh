try {
  process.loadEnvFile?.(".env");
} catch {
  // Ignore if already provided by environment
}

import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  auditLogs,
  orgUnits,
  personnel,
  positionCatalog,
  roles,
  teachingDisciplines,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { markManualOverrides } from "@/modules/ingestion/contracts";
import { parseHrmOrgUnitText } from "@/modules/ingestion/parsers/hrm-org-unit";

const SAMPLE_HRM_TEXT = `استاناداره کل آموزش وپرورش استان مازندرانمنطقهچمستانکد واحد28000503
نام واحدشهیدعباسعلی ناطق نوری چمستاندورهابتداییجنسیتپسرانه
نوبتاولمحل استقرارشهریوضعیتضميمه دارد
نوع ادارهدولتي عادي nullنوع واحد سازمانیمدرسهدرجه مدرسه0
تعداد آزمایشگاه0تعداد کارگاه0تعداد کامپیوتر سایت0
تعداد دانش آموز این واحد و ضمیمه ها321تعداد دانش آموز این واحد321تعداد دانش آموزان خوابگاهی0
تعداد آشپزخانه0تعداد سلف سرویس0تعداد اتاق سرایداری0
تعداد دانش آموزان تلفیقی0حالت فعالیتفعالنوع مجتمعغير مجتمع`;

describe("database schema constraints, seeds, and ingestion contracts", () => {
  const createdOrgUnitIds: string[] = [];
  const createdPersonnelIds: string[] = [];
  const createdAssignmentIds: string[] = [];
  const createdDisciplineIds: string[] = [];

  afterAll(async () => {
    for (const id of createdAssignmentIds) {
      await db.delete(assignments).where(eq(assignments.id, id));
    }
    for (const id of createdPersonnelIds) {
      await db.delete(personnel).where(eq(personnel.id, id));
    }
    for (const id of createdOrgUnitIds) {
      await db.delete(orgUnits).where(eq(orgUnits.id, id));
    }
    for (const id of createdDisciplineIds) {
      await db
        .delete(teachingDisciplines)
        .where(eq(teachingDisciplines.id, id));
    }
    await pool.end();
  });

  it("seeds the 5 default roles and current academic year idempotently", async () => {
    await seedDefaultRolesAndCatalogs();
    await seedDefaultRolesAndCatalogs();

    const allRoles = await db.select().from(roles);
    expect(allRoles.map((r) => r.key).sort()).toEqual([
      "education_specialist",
      "executive",
      "hr_specialist",
      "partner_viewer",
      "super_admin",
    ]);

    const years = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.code, "1405-1406"));
    expect(years).toHaveLength(1);
    expect(years[0].isCurrent).toBe(true);

    const positions = await db.select().from(positionCatalog);
    const principalPos = positions.find((p) => p.code === "principal");
    const teacherPos = positions.find((p) => p.code === "teacher");
    expect(principalPos?.defaultObligatedHours).toBe("36.00");
    expect(teacherPos?.defaultObligatedHours).toBe("24.00");
  });

  it("allows re-creating soft-deleted unit_code and national_code while rejecting active duplicates", async () => {
    const [firstUnit] = await db
      .insert(orgUnits)
      .values({
        unitCode: "TEST-SCH-100",
        name: "مدرسه آزمایشی اول",
        unitType: "school",
      })
      .returning();
    createdOrgUnitIds.push(firstUnit.id);

    await expect(
      db.insert(orgUnits).values({
        unitCode: "TEST-SCH-100",
        name: "مدرسه تکراری فعال",
        unitType: "school",
      })
    ).rejects.toThrow();

    await db
      .update(orgUnits)
      .set({ deletedAt: new Date() })
      .where(eq(orgUnits.id, firstUnit.id));

    const [recreatedUnit] = await db
      .insert(orgUnits)
      .values({
        unitCode: "TEST-SCH-100",
        name: "مدرسه آزمایشی بازسازی‌شده",
        unitType: "school",
      })
      .returning();
    createdOrgUnitIds.push(recreatedUnit.id);
    expect(recreatedUnit.unitCode).toBe("TEST-SCH-100");

    const [firstPerson] = await db
      .insert(personnel)
      .values({
        nationalCode: "0010350829",
        firstName: "علی",
        lastName: "رضایی",
      })
      .returning();
    createdPersonnelIds.push(firstPerson.id);

    await db
      .update(personnel)
      .set({ deletedAt: new Date() })
      .where(eq(personnel.id, firstPerson.id));

    const [recreatedPerson] = await db
      .insert(personnel)
      .values({
        nationalCode: "0010350829",
        firstName: "علی",
        lastName: "رضایی",
      })
      .returning();
    createdPersonnelIds.push(recreatedPerson.id);
    expect(recreatedPerson.nationalCode).toBe("0010350829");
  });

  it("supports simultaneous dual-role assignments in the same school and academic year", async () => {
    await seedDefaultRolesAndCatalogs();
    const [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.code, "1405-1406"));

    const [unit] = await db
      .insert(orgUnits)
      .values({
        unitCode: "TEST-DUAL-200",
        name: "دبیرستان نمونه",
        unitType: "school",
      })
      .returning();
    createdOrgUnitIds.push(unit.id);

    const [person] = await db
      .insert(personnel)
      .values({
        nationalCode: "0077654321",
        firstName: "حسن",
        lastName: "محمدی",
      })
      .returning();
    createdPersonnelIds.push(person.id);

    const [arabic] = await db
      .insert(teachingDisciplines)
      .values({
        code: "TEST-ARABIC",
        name: "عربی",
        aliases: ["زبان عربی"],
      })
      .returning();
    createdDisciplineIds.push(arabic.id);

    const [principalRow] = await db
      .insert(assignments)
      .values({
        academicYearId: year.id,
        personnelId: person.id,
        orgUnitId: unit.id,
        roleType: "principal",
        obligatedHours: "12.00",
        nonObligatedHours: "0.00",
      })
      .returning();
    createdAssignmentIds.push(principalRow.id);

    const [teacherRow] = await db
      .insert(assignments)
      .values({
        academicYearId: year.id,
        personnelId: person.id,
        orgUnitId: unit.id,
        roleType: "teacher",
        teachingDisciplineId: arabic.id,
        obligatedHours: "12.00",
        nonObligatedHours: "6.00",
      })
      .returning();
    createdAssignmentIds.push(teacherRow.id);

    expect(principalRow.roleType).toBe("principal");
    expect(teacherRow.roleType).toBe("teacher");
  });

  it("merges manualOverrides in source_meta without duplicates", () => {
    const first = markManualOverrides(null, ["phone", "address"]);
    const second = markManualOverrides(first, ["address", "postalCode"]);
    expect(second).toEqual({
      sourceType: "manual",
      manualOverrides: ["phone", "address", "postalCode"],
    });
  });

  it("parses copy-pasted Ministry HRM org_unit text accurately", () => {
    const parsed = parseHrmOrgUnitText(SAMPLE_HRM_TEXT);
    expect(parsed.unitCode).toBe("28000503");
    expect(parsed.complexType).toBe("غیر مجتمع");
    expect(parsed.studentCount).toBe(321);

    const fullPageParsed = parseHrmOrgUnitText(
      SAMPLE_HRM_TEXT +
        "\nردیف\n[اعمال فیلتر](https://hrm.medu.ir/#)[رشته](https://hrm.medu.ir/#)\n1\nابتدایی\nاول\n2\n2\n35\n35"
    );
    expect(fullPageParsed).toEqual(parsed);

    // Inline school name containing the word "دوره" must not truncate name before the real دوره field
    const trickyInline = parseHrmOrgUnitText(
      "کد واحد28000999\nنام واحددبیرستان دوره اول شهید بهشتیدورهمتوسطه اولجنسیتپسرانه"
    );
    expect(trickyInline.name).toBe("دبیرستان دوره اول شهید بهشتی");
    expect(trickyInline.educationLevel).toBe("متوسطه اول");

    // Multi-line standalone labels must not split on label keywords appearing inside values
    const trickyMultiline = parseHrmOrgUnitText(`استان
اداره کل آموزش وپرورش استان مازندران
منطقه
چمستان
کد واحد
28000888
نام واحد
دبیرستان دوره اول شهید بهشتی
دوره
متوسطه اول
تلفن
01144662211`);
    expect(trickyMultiline.name).toBe("دبیرستان دوره اول شهید بهشتی");
    expect(trickyMultiline.educationLevel).toBe("متوسطه اول");
    expect(trickyMultiline.phone).toBe("01144662211");
  });

  it("runs against the dedicated test database", async () => {
    const result = await db.execute(sql`select current_database() as name`);
    const name = (result.rows[0] as { name?: string } | undefined)?.name;
    expect(name).toMatch(/_test$/);
  });

  it("enforces append-only audit logs at the database level", async () => {
    const updateError = await db
      .transaction(async (tx) => {
        const [row] = await tx
          .insert(auditLogs)
          .values({ action: "test.immutable", module: "test" })
          .returning({ id: auditLogs.id });
        await tx
          .update(auditLogs)
          .set({ action: "test.changed" })
          .where(eq(auditLogs.id, row.id));
      })
      .catch((error: unknown) => error);
    expect(updateError).toBeInstanceOf(Error);
    expect((updateError as { cause?: Error }).cause?.message).toMatch(
      /append-only/
    );

    const deleteError = await db
      .transaction(async (tx) => {
        const [row] = await tx
          .insert(auditLogs)
          .values({ action: "test.immutable", module: "test" })
          .returning({ id: auditLogs.id });
        await tx.delete(auditLogs).where(eq(auditLogs.id, row.id));
      })
      .catch((error: unknown) => error);
    expect(deleteError).toBeInstanceOf(Error);
    expect((deleteError as { cause?: Error }).cause?.message).toMatch(
      /append-only/
    );
  });
});
