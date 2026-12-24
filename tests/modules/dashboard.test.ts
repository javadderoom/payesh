import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
  teachingDisciplines,
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { UnauthorizedError } from "@/core/rbac/permissions";
import {
  createOrgUnit,
  upsertUnitStaffingNeed,
} from "@/modules/org-units/service";
import { getDashboardStats } from "@/modules/reporting/dashboard-stats";

describe("dashboard statistics", () => {
  const createdUserIds: string[] = [];
  const createdOrgUnitIds: string[] = [];
  const createdPersonnelIds: string[] = [];
  const createdAssignmentIds: string[] = [];
  const createdDisciplineIds: string[] = [];
  const createdAcademicYearIds: string[] = [];

  let eduActor: SessionUser;
  let partnerActor: SessionUser;
  let unitsOnlyActor: SessionUser;
  let currentYearId: string;
  let arabicDisciplineId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();

    const unique = Math.floor(100000 + Math.random() * 900000);
    const [u1] = await db
      .insert(users)
      .values({
        username: `dash_spec_${unique}`,
        nationalCode: `93${unique}44`,
        mobile: `09133${unique}`,
        fullName: "کارشناس داشبورد آزمایشی",
        passwordHash: await hashPassword("DashSpec!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    createdUserIds.push(u1.id);

    const base = {
      id: u1.id,
      nationalCode: u1.nationalCode,
      mobile: u1.mobile,
      fullName: u1.fullName,
      mustChangePassword: false,
    };
    eduActor = {
      ...base,
      username: u1.username,
      roleKeys: ["super_admin"],
      permissions: [
        "org_units:view",
        "org_units:edit",
        "personnel:view",
        "personnel:edit",
        "reports:view",
      ],
    };
    partnerActor = {
      ...base,
      username: "dash_partner",
      roleKeys: ["partner_viewer"],
      permissions: ["personnel:view", "reports:view"],
    };
    unitsOnlyActor = {
      ...base,
      username: "dash_units_only",
      roleKeys: ["education_specialist"],
      permissions: ["org_units:view"],
    };

    let [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.isCurrent, true));
    if (!year) {
      await db
        .update(academicYears)
        .set({ isCurrent: true })
        .where(eq(academicYears.code, "1405-1406"));
      [year] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isCurrent, true));
    }
    currentYearId = year.id;

    const [arabic] = await db
      .insert(teachingDisciplines)
      .values({
        code: `DASH_AR_${unique}`,
        name: "عربی داشبورد",
      })
      .returning();
    arabicDisciplineId = arabic.id;
    createdDisciplineIds.push(arabic.id);
  });

  afterAll(async () => {
    if (createdAssignmentIds.length > 0) {
      await db
        .delete(assignments)
        .where(inArray(assignments.id, createdAssignmentIds));
    }
    if (createdOrgUnitIds.length > 0) {
      await db
        .delete(unitStaffingNeeds)
        .where(inArray(unitStaffingNeeds.orgUnitId, createdOrgUnitIds));
      await db.delete(orgUnits).where(inArray(orgUnits.id, createdOrgUnitIds));
    }
    if (createdPersonnelIds.length > 0) {
      await db
        .delete(personnel)
        .where(inArray(personnel.id, createdPersonnelIds));
    }
    if (createdDisciplineIds.length > 0) {
      await db
        .delete(teachingDisciplines)
        .where(inArray(teachingDisciplines.id, createdDisciplineIds));
    }
    if (createdAcademicYearIds.length > 0) {
      await db
        .delete(academicYears)
        .where(inArray(academicYears.id, createdAcademicYearIds));
    }
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("aggregates KPIs and the current-year staffing balance", async () => {
    const code = `DASH-${Math.floor(10000 + Math.random() * 90000)}`;
    const school = await createOrgUnit(
      eduActor,
      { unitCode: code, name: "مدرسه داشبورد", unitType: "school" },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    const before = await getDashboardStats(eduActor);
    expect(before.orgUnits).not.toBeNull();
    expect(before.personnelTotal).not.toBeNull();
    expect(before.activeAssignments).not.toBeNull();
    expect(before.staffing).not.toBeNull();

    await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        requiredHours: 24,
      },
      "127.0.0.1"
    );

    const unique = Math.floor(100000 + Math.random() * 900000);
    const [person] = await db
      .insert(personnel)
      .values({
        nationalCode: `95${unique}33`,
        firstName: "داشبورد",
        lastName: "آزمون",
      })
      .returning();
    createdPersonnelIds.push(person.id);

    const [assignment] = await db
      .insert(assignments)
      .values({
        academicYearId: currentYearId,
        personnelId: person.id,
        orgUnitId: school.id,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        obligatedHours: "12.00",
      })
      .returning();
    createdAssignmentIds.push(assignment.id);

    const after = await getDashboardStats(eduActor);

    expect(after.staffing!.requiredHours - before.staffing!.requiredHours).toBe(
      24
    );
    expect(after.staffing!.assignedHours - before.staffing!.assignedHours).toBe(
      12
    );
    expect(after.staffing!.shortageHours - before.staffing!.shortageHours).toBe(
      12
    );
    expect(after.staffing!.surplusHours - before.staffing!.surplusHours).toBe(0);
    expect(
      after.staffing!.schools.shortageHours -
        before.staffing!.schools.shortageHours
    ).toBe(12);
    expect(
      after.staffing!.schools.netHours - before.staffing!.schools.netHours
    ).toBe(-12);
    expect(
      after.staffing!.adminUnits.shortageHours -
        before.staffing!.adminUnits.shortageHours
    ).toBe(0);
    expect(
      after.activeAssignments! - before.activeAssignments!
    ).toBe(1);

    // Active assignments from other academic years must not affect the current-year KPI.
    const [otherYear] = await db
      .insert(academicYears)
      .values({
        code: `98${Math.floor(100000 + Math.random() * 899999)}`,
        title: "سال تحصیلی غیرجاری آزمایشی",
        isCurrent: false,
      })
      .returning();
    createdAcademicYearIds.push(otherYear.id);

    const [otherYearAssignment] = await db
      .insert(assignments)
      .values({
        academicYearId: otherYear.id,
        personnelId: person.id,
        orgUnitId: school.id,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        obligatedHours: "8.00",
      })
      .returning();
    createdAssignmentIds.push(otherYearAssignment.id);

    const withOtherYear = await getDashboardStats(eduActor);
    expect(withOtherYear.activeAssignments).toBe(after.activeAssignments);
    expect(withOtherYear.staffing!.assignedHours).toBe(after.staffing!.assignedHours);
  });

  it("hides every block the actor has no permission for", async () => {
    const partner = await getDashboardStats(partnerActor);
    expect(partner.orgUnits).toBeNull();
    expect(partner.staffing).toBeNull();
    expect(typeof partner.personnelTotal).toBe("number");
    expect(typeof partner.activeAssignments).toBe("number");

    const unitsOnly = await getDashboardStats(unitsOnlyActor);
    expect(unitsOnly.orgUnits).not.toBeNull();
    expect(unitsOnly.personnelTotal).toBeNull();
    expect(unitsOnly.activeAssignments).toBeNull();
    expect(unitsOnly.staffing).toBeNull();
  });

  it("requires an authenticated actor", async () => {
    await expect(getDashboardStats(null)).rejects.toThrow(UnauthorizedError);
  });
});
