try {
  process.loadEnvFile?.(".env");
} catch {
  // Ignore if already provided by environment
}

import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  roles,
  teachingDisciplines,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  markManualOverrides,
  parseHrmOrgUnitText,
} from "@/modules/ingestion/contracts";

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
    expect(parsed).toEqual({
      province: "اداره کل آموزش وپرورش استان مازندران",
      district: "چمستان",
      unitCode: "28000503",
      name: "شهیدعباسعلی ناطق نوری چمستان",
      educationLevel: "ابتدایی",
      genderType: "پسرانه",
      shiftType: "اول",
      locationType: "شهری",
      annexStatus: "ضمیمه دارد",
      governanceType: "دولتی عادی",
      unitType: "school",
      schoolGrade: 0,
      labCount: 0,
      workshopCount: 0,
      siteComputerCount: 0,
      studentCountTotal: 321,
      studentCount: 321,
      dormStudentCount: 0,
      kitchenCount: 0,
      diningHallCount: 0,
      janitorRoomCount: 0,
      inclusiveStudentCount: 0,
      activityStatus: "فعال",
      isActive: true,
      complexType: "غیر مجتمع",
    });
  });
});
