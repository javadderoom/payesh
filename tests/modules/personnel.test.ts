import { desc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  auditLogs,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  createAssignment,
  createPersonnel,
  getPersonnelDetail,
  listAssignments,
  listPersonnel,
  restorePersonnel,
  softDeleteAssignment,
  softDeletePersonnel,
  updateAssignment,
  updatePersonnel,
  upsertPersonnelYearlyProfile,
} from "@/modules/personnel/service";

describe("personnel, yearly obligated profiles & dual-role assignments", () => {
  const createdPersonnelIds: string[] = [];
  const createdOrgUnitIds: string[] = [];
  const createdDisciplineIds: string[] = [];
  const createdUserIds: string[] = [];

  let hrActor: SessionUser;
  let partnerActor: SessionUser;
  let eduActor: SessionUser;
  let currentYearId: string;
  let arabicDisciplineId: string;
  let mathDisciplineId: string;
  let teacherPositionId: string;
  let principalPositionId: string;
  let testSchoolId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();

    const unique = Math.floor(100000 + Math.random() * 900000);
    const [u1] = await db
      .insert(users)
      .values({
        username: `hr_spec_${unique}`,
        nationalCode: `96${unique}11`,
        mobile: `09123${unique}`,
        fullName: "کارشناس نیروی انسانی آزمایشی",
        passwordHash: await hashPassword("HrSpec!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    createdUserIds.push(u1.id);

    hrActor = {
      id: u1.id,
      username: u1.username,
      nationalCode: u1.nationalCode,
      mobile: u1.mobile,
      fullName: u1.fullName,
      mustChangePassword: false,
      roleKeys: ["hr_specialist"],
      permissions: [
        "org_units:view",
        "personnel:view",
        "personnel:edit",
        "reports:view",
      ],
    };

    partnerActor = {
      id: u1.id,
      username: "finance_partner",
      nationalCode: "0077654321",
      mobile: "09120000020",
      fullName: "کارشناس امور مالی",
      mustChangePassword: false,
      roleKeys: ["partner_viewer"],
      permissions: ["personnel:view", "reports:view"],
    };

    eduActor = {
      id: u1.id,
      username: "edu_specialist",
      nationalCode: "0010350837",
      mobile: "09120000021",
      fullName: "کارشناس آموزش",
      mustChangePassword: false,
      roleKeys: ["education_specialist"],
      permissions: ["org_units:view", "org_units:edit", "personnel:view"],
    };

    const [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.code, "1405-1406"));
    currentYearId = year.id;

    const [arabic] = await db
      .insert(teachingDisciplines)
      .values({
        code: `PER_AR_${unique}`,
        name: "عربی",
        aliases: ["زبان عربی"],
      })
      .returning();
    const [math] = await db
      .insert(teachingDisciplines)
      .values({
        code: `PER_MATH_${unique}`,
        name: "ریاضی",
        aliases: ["رياضي"],
      })
      .returning();
    arabicDisciplineId = arabic.id;
    mathDisciplineId = math.id;
    createdDisciplineIds.push(arabic.id, math.id);

    const positions = await db.select().from(positionCatalog);
    teacherPositionId = positions.find((p) => p.code === "teacher")!.id;
    principalPositionId = positions.find((p) => p.code === "principal")!.id;

    const [school] = await db
      .insert(orgUnits)
      .values({
        unitCode: `PER-SCH-${unique}`,
        name: "دبیرستان نمونه آزمایشی پرسنل",
        unitType: "school",
      })
      .returning();
    testSchoolId = school.id;
    createdOrgUnitIds.push(school.id);
  });

  afterAll(async () => {
    if (createdPersonnelIds.length > 0) {
      await db
        .delete(assignments)
        .where(inArray(assignments.personnelId, createdPersonnelIds));
      await db
        .delete(personnel)
        .where(inArray(personnel.id, createdPersonnelIds));
    }
    if (createdOrgUnitIds.length > 0) {
      await db
        .delete(orgUnits)
        .where(inArray(orgUnits.id, createdOrgUnitIds));
    }
    if (createdDisciplineIds.length > 0) {
      await db
        .delete(teachingDisciplines)
        .where(inArray(teachingDisciplines.id, createdDisciplineIds));
    }
    if (createdUserIds.length > 0) {
      await db
        .delete(auditLogs)
        .where(inArray(auditLogs.actorId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("normalizes Persian digits and Arabic characters, enforces national code uniqueness, and tracks primary vs current tracks", async () => {
    await expect(
      createPersonnel(
        hrActor,
        {
          nationalCode: "1111111111",
          firstName: "کاربر",
          lastName: "نامعتبر",
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    const created = await createPersonnel(
      hrActor,
      {
        nationalCode: "۰۰۱۰۳۵۰۸۲۹",
        personnelCode: "۲۰۹۸۲۴۳۵.۰",
        firstName: "مهدي",
        lastName: "كماليان",
        mobile: "۰۹۱۲۳۴۵۶۷۸۹",
        occupationalCategory: "آموزشي وفرهنگي",
        primaryJobFamily: "آموزگاري",
        teachingJobFamily: "دبيري",
        primaryPostTitle: "آموزگار",
        primaryPositionId: teacherPositionId,
        primaryDisciplineId: mathDisciplineId,
        defaultObligatedHours: 24,
        qualifiedRoles: ["teacher", "principal"],
        qualifiedDisciplineIds: [mathDisciplineId, arabicDisciplineId],
      },
      "127.0.0.1"
    );
    createdPersonnelIds.push(created.id);

    expect(created.nationalCode).toBe("0010350829");
    expect(created.personnelCode).toBe("20982435");
    expect(created.firstName).toBe("مهدی");
    expect(created.lastName).toBe("کمالیان");
    expect(created.primaryDisciplineId).toBe(mathDisciplineId);
    expect(created.currentDisciplineId).toBe(mathDisciplineId);
    expect(created.currentJobFamily).toBe("آموزگاری");

    // Duplicate active national code must fail with ConflictError
    await expect(
      createPersonnel(
        hrActor,
        {
          nationalCode: "0010350829",
          firstName: "تکراری",
          lastName: "آزمایشی",
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ConflictError);

    // Search using Arabic characters finds normalized Persian record
    const byArabic = await listPersonnel(partnerActor, { search: "مهدي كماليان" });
    expect(byArabic.items.some((p) => p.id === created.id)).toBe(true);

    // Updating current discipline & current job family preserves primary tracks
    const updated = await updatePersonnel(
      hrActor,
      created.id,
      {
        currentJobFamily: "مدیریت واحد آموزشی",
        currentDisciplineId: arabicDisciplineId,
        primaryPostTitle: "مدیر مدرسه دوره اول متوسطه",
        educationalPostTitle: "دبیر",
      },
      "127.0.0.1"
    );
    expect(updated.primaryDisciplineId).toBe(mathDisciplineId);
    expect(updated.currentDisciplineId).toBe(arabicDisciplineId);
    expect(updated.primaryJobFamily).toBe("آموزگاری");
    expect(updated.currentJobFamily).toBe("مدیریت واحد آموزشی");
  });

  it("logs personnel.view audit event, manages yearly profiles, and supports simultaneous dual-role assignments", async () => {
    const person = await createPersonnel(
      hrActor,
      {
        nationalCode: "0010350837",
        firstName: "سارا",
        lastName: "باقری",
        primaryPositionId: principalPositionId,
        primaryDisciplineId: arabicDisciplineId,
        defaultObligatedHours: 24,
        serviceYears: 22,
        qualifiedRoles: ["principal", "teacher"],
        qualifiedDisciplineIds: [arabicDisciplineId],
      },
      "127.0.0.1"
    );
    createdPersonnelIds.push(person.id);

    // Yearly obligated profile sets 20h target without altering defaultObligatedHours (24h)
    const yearly = await upsertPersonnelYearlyProfile(
      hrActor,
      {
        academicYearId: currentYearId,
        personnelId: person.id,
        obligatedHoursTarget: 20,
        reductionReason: "تقلیل سابقه بالای ۲۰ سال",
      },
      "127.0.0.1"
    );
    expect(yearly.obligatedHoursTarget).toBe("20.00");

    // Role vs discipline invariants
    await expect(
      createAssignment(
        hrActor,
        {
          academicYearId: currentYearId,
          personnelId: person.id,
          orgUnitId: testSchoolId,
          roleType: "teacher",
          obligatedHours: 12,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    await expect(
      createAssignment(
        hrActor,
        {
          academicYearId: currentYearId,
          personnelId: person.id,
          orgUnitId: testSchoolId,
          roleType: "principal",
          teachingDisciplineId: arabicDisciplineId,
          obligatedHours: 24,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    await expect(
      createAssignment(
        hrActor,
        {
          academicYearId: currentYearId,
          personnelId: person.id,
          orgUnitId: testSchoolId,
          roleType: "principal",
          obligatedHours: 0,
          nonObligatedHours: 0,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    // Dual concurrent roles in the same school and academic year
    const aPrincipal = await createAssignment(
      hrActor,
      {
        academicYearId: currentYearId,
        personnelId: person.id,
        orgUnitId: testSchoolId,
        roleType: "principal",
        obligatedHours: 12,
        nonObligatedHours: 0,
        decreeNumber: "DEC-P-1",
      },
      "127.0.0.1"
    );
    const aTeacher = await createAssignment(
      hrActor,
      {
        academicYearId: currentYearId,
        personnelId: person.id,
        orgUnitId: testSchoolId,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        obligatedHours: 12,
        nonObligatedHours: 6,
        decreeNumber: "DEC-T-2",
      },
      "127.0.0.1"
    );
    expect(aPrincipal.roleType).toBe("principal");
    expect(aTeacher.roleType).toBe("teacher");

    const updatedAssign = await updateAssignment(
      hrActor,
      aTeacher.id,
      { nonObligatedHours: 8 },
      "127.0.0.1"
    );
    expect(updatedAssign.nonObligatedHours).toBe("8.00");

    const detail = await getPersonnelDetail(partnerActor, person.id, "10.0.0.5");
    expect(detail.defaultObligatedHours).toBe("24.00");
    expect(detail.createdByName).toBe(hrActor.fullName);
    expect(detail.assignments).toHaveLength(2);
    expect(detail.yearlyProfiles).toHaveLength(1);

    const viewLogs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, person.id))
      .orderBy(desc(auditLogs.createdAt));
    expect(viewLogs.some((l) => l.action === "personnel.view")).toBe(true);

    // Soft-deleting assignment excludes it from listAssignments
    await softDeleteAssignment(hrActor, aTeacher.id, "127.0.0.1");
    const activeAssigns = await listAssignments(partnerActor, {
      personnelId: person.id,
    });
    expect(activeAssigns.items).toHaveLength(1);

    // Switching role from teacher -> principal without teachingDisciplineId clears discipline cleanly,
    // while explicit teachingDisciplineId on principal still rejects with ValidationError
    const switchableTeacher = await createAssignment(
      hrActor,
      {
        academicYearId: currentYearId,
        personnelId: person.id,
        orgUnitId: testSchoolId,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        obligatedHours: 6,
      },
      "127.0.0.1"
    );
    await expect(
      updateAssignment(
        hrActor,
        switchableTeacher.id,
        { roleType: "principal", teachingDisciplineId: arabicDisciplineId },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    const switchedToPrincipal = await updateAssignment(
      hrActor,
      switchableTeacher.id,
      { roleType: "principal", obligatedHours: 10 },
      "127.0.0.1"
    );
    expect(switchedToPrincipal.roleType).toBe("principal");
    expect(switchedToPrincipal.teachingDisciplineId).toBeNull();

    await softDeleteAssignment(hrActor, switchableTeacher.id, "127.0.0.1");
  });

  it("soft-deletes and restores personnel while enforcing RBAC", async () => {
    await expect(
      createPersonnel(
        partnerActor,
        {
          nationalCode: "0067749828",
          firstName: "تست",
          lastName: "غیرمجاز",
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);

    await expect(
      createAssignment(
        eduActor,
        {
          academicYearId: currentYearId,
          personnelId: createdPersonnelIds[0],
          orgUnitId: testSchoolId,
          roleType: "principal",
          obligatedHours: 12,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);

    const tempPerson = await createPersonnel(
      hrActor,
      {
        nationalCode: "0067749828",
        firstName: "حذف",
        lastName: "موقت",
      },
      "127.0.0.1"
    );
    createdPersonnelIds.push(tempPerson.id);

    // Personnel with active assignment cannot be soft-deleted until assignment is removed/ended
    const blockingAssign = await createAssignment(
      hrActor,
      {
        academicYearId: currentYearId,
        personnelId: tempPerson.id,
        orgUnitId: testSchoolId,
        roleType: "principal",
        obligatedHours: 12,
      },
      "127.0.0.1"
    );
    await expect(
      softDeletePersonnel(hrActor, tempPerson.id, "127.0.0.1")
    ).rejects.toThrow(ConflictError);

    await softDeleteAssignment(hrActor, blockingAssign.id, "127.0.0.1");

    await softDeletePersonnel(hrActor, tempPerson.id, "127.0.0.1");
    const afterDelete = await listPersonnel(partnerActor, {
      search: "0067749828",
    });
    expect(afterDelete.items).toHaveLength(0);

    const restored = await restorePersonnel(hrActor, tempPerson.id, "127.0.0.1");
    expect(restored.deletedAt).toBeNull();
  });
});
