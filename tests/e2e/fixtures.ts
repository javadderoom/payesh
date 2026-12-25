import { and, eq, inArray, isNull } from "drizzle-orm";
import { hashPassword } from "@/core/auth/password";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  ingestionRuns,
  orgUnits,
  personnel,
  personnelQualifiedDisciplines,
  personnelYearlyProfiles,
  roles,
  sessions,
  teachingDisciplines,
  unitStaffingNeeds,
  userRoles,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  E2E_ADMIN,
  E2E_ANNEX_UNIT_CODE,
  E2E_CRUD_PERSONNEL_NATIONAL_CODE,
  E2E_ENTRY_NATIONAL_CODE,
  E2E_IMPORT_CORRECTED_NATIONAL_CODE,
  E2E_IMPORT_NATIONAL_CODE,
  E2E_PARENT_UNIT_CODE,
  E2E_PERSONNEL_NATIONAL_CODE,
  E2E_STAFFING_DISC_ART_CODE,
  E2E_STAFFING_DISC_MATH_CODE,
  E2E_STAFFING_POOL_UNIT_CODE,
  E2E_STAFFING_POOL_UNIT_NAME,
  E2E_STAFFING_SCHOOL_CODE,
  E2E_STAFFING_SCHOOL_NAME,
  E2E_STAFFING_TEACHER_NATIONAL_CODE,
  E2E_UNIT_CODE,
  E2E_UNIT_NAME,
} from "./test-data";

/** People the browser flows create, keyed by national code. */
const UI_CREATED_NATIONAL_CODES = [
  E2E_ENTRY_NATIONAL_CODE,
  E2E_IMPORT_NATIONAL_CODE,
  E2E_IMPORT_CORRECTED_NATIONAL_CODE,
  E2E_CRUD_PERSONNEL_NATIONAL_CODE,
  E2E_STAFFING_TEACHER_NATIONAL_CODE,
];

const UI_CREATED_UNIT_CODES = [
  E2E_ANNEX_UNIT_CODE,
  E2E_PARENT_UNIT_CODE,
  E2E_STAFFING_POOL_UNIT_CODE,
  E2E_STAFFING_SCHOOL_CODE,
];

const UI_CREATED_DISC_CODES = [
  E2E_STAFFING_DISC_MATH_CODE,
  E2E_STAFFING_DISC_ART_CODE,
];

/**
 * Removes the people the browser flows create. Runs before setup and after
 * the test, so a failed earlier run cannot block the next one.
 */
async function removeUiCreatedPeople() {
  const rows = await db
    .select({ id: personnel.id })
    .from(personnel)
    .where(inArray(personnel.nationalCode, UI_CREATED_NATIONAL_CODES));
  for (const person of rows) {
    await db.delete(assignments).where(eq(assignments.personnelId, person.id));
    await db
      .delete(personnelYearlyProfiles)
      .where(eq(personnelYearlyProfiles.personnelId, person.id));
    await db
      .delete(personnelQualifiedDisciplines)
      .where(eq(personnelQualifiedDisciplines.personnelId, person.id));
    await db.delete(personnel).where(eq(personnel.id, person.id));
  }
  await db
    .delete(ingestionRuns)
    .where(eq(ingestionRuns.filename, "staff-e2e.csv"));

  const unitRows = await db
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(inArray(orgUnits.unitCode, UI_CREATED_UNIT_CODES));
  for (const unit of unitRows) {
    await db.delete(assignments).where(eq(assignments.orgUnitId, unit.id));
    await db
      .delete(unitStaffingNeeds)
      .where(eq(unitStaffingNeeds.orgUnitId, unit.id));
    await db
      .update(orgUnits)
      .set({ parentSchoolId: null })
      .where(eq(orgUnits.parentSchoolId, unit.id));
    await db.delete(orgUnits).where(eq(orgUnits.id, unit.id));
  }

  const discRows = await db
    .select({ id: teachingDisciplines.id })
    .from(teachingDisciplines)
    .where(inArray(teachingDisciplines.code, UI_CREATED_DISC_CODES));
  for (const disc of discRows) {
    await db
      .delete(personnelQualifiedDisciplines)
      .where(eq(personnelQualifiedDisciplines.teachingDisciplineId, disc.id));
    await db
      .delete(assignments)
      .where(eq(assignments.teachingDisciplineId, disc.id));
    await db
      .delete(unitStaffingNeeds)
      .where(eq(unitStaffingNeeds.teachingDisciplineId, disc.id));
    await db.delete(teachingDisciplines).where(eq(teachingDisciplines.id, disc.id));
  }
}

/**
 * Resets a dedicated super-admin user (forced password change) and one
 * school, staffing need, person and assignment. Idempotent: reruns reuse
 * the rows. Never touches real accounts.
 */
async function setup() {
  await seedDefaultRolesAndCatalogs();
  await removeUiCreatedPeople();

  const [superAdminRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.key, "super_admin"))
    .limit(1);
  if (!superAdminRole) {
    throw new Error("نقش super_admin یافت نشد.");
  }

  const passwordHash = await hashPassword(E2E_ADMIN.initialPassword);
  const [existingUser] = await db
    .select()
    .from(users)
    .where(and(eq(users.username, E2E_ADMIN.username), isNull(users.deletedAt)))
    .limit(1);

  let adminId: string;
  if (existingUser) {
    await db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: true,
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingUser.id));
    adminId = existingUser.id;
  } else {
    const [created] = await db
      .insert(users)
      .values({
        username: E2E_ADMIN.username,
        nationalCode: E2E_ADMIN.nationalCode,
        mobile: E2E_ADMIN.mobile,
        fullName: E2E_ADMIN.fullName,
        passwordHash,
        mustChangePassword: true,
        isActive: true,
      })
      .returning({ id: users.id });
    adminId = created.id;
  }

  // Drop stale sessions so the forced change always starts clean.
  await db.delete(sessions).where(eq(sessions.userId, adminId));

  const [roleLink] = await db
    .select()
    .from(userRoles)
    .where(
      and(eq(userRoles.userId, adminId), eq(userRoles.roleId, superAdminRole.id))
    )
    .limit(1);
  if (!roleLink) {
    await db
      .insert(userRoles)
      .values({ userId: adminId, roleId: superAdminRole.id });
  }

  const [existingUnit] = await db
    .select()
    .from(orgUnits)
    .where(
      and(eq(orgUnits.unitCode, E2E_UNIT_CODE), isNull(orgUnits.deletedAt))
    )
    .limit(1);
  const unitId =
    existingUnit?.id ??
    (
      await db
        .insert(orgUnits)
        .values({
          unitCode: E2E_UNIT_CODE,
          name: E2E_UNIT_NAME,
          unitType: "school",
          educationLevel: "ابتدایی",
          studentCount: 100,
        })
        .returning({ id: orgUnits.id })
    )[0].id;

  const [year] = await db
    .select()
    .from(academicYears)
    .where(eq(academicYears.isCurrent, true))
    .limit(1);
  if (!year) {
    throw new Error("سال تحصیلی جاری تعریف نشده است.");
  }

  const [existingNeed] = await db
    .select()
    .from(unitStaffingNeeds)
    .where(
      and(
        eq(unitStaffingNeeds.orgUnitId, unitId),
        eq(unitStaffingNeeds.academicYearId, year.id),
        isNull(unitStaffingNeeds.deletedAt)
      )
    )
    .limit(1);
  if (!existingNeed) {
    await db.insert(unitStaffingNeeds).values({
      academicYearId: year.id,
      orgUnitId: unitId,
      roleType: "teacher",
      requiredHours: "24.00",
    });
  }

  const [existingPerson] = await db
    .select()
    .from(personnel)
    .where(
      and(
        eq(personnel.nationalCode, E2E_PERSONNEL_NATIONAL_CODE),
        isNull(personnel.deletedAt)
      )
    )
    .limit(1);
  const personId =
    existingPerson?.id ??
    (
      await db
        .insert(personnel)
        .values({
          nationalCode: E2E_PERSONNEL_NATIONAL_CODE,
          firstName: "آزمون",
          lastName: "E2E",
          staffCategory: "school_staff",
        })
        .returning({ id: personnel.id })
    )[0].id;

  const [existingAssignment] = await db
    .select()
    .from(assignments)
    .where(
      and(
        eq(assignments.personnelId, personId),
        eq(assignments.orgUnitId, unitId),
        isNull(assignments.deletedAt)
      )
    )
    .limit(1);
  if (!existingAssignment) {
    await db.insert(assignments).values({
      academicYearId: year.id,
      personnelId: personId,
      orgUnitId: unitId,
      roleType: "teacher",
      obligatedHours: "12.00",
    });
  }

  // Dedicated staffing workbench E2E fixture: manual pool admin unit + boys school + female art teacher.
  const [mathDisc] = await db
    .insert(teachingDisciplines)
    .values({ code: E2E_STAFFING_DISC_MATH_CODE, name: "ریاضی جایابی E2E" })
    .returning();
  const [artDisc] = await db
    .insert(teachingDisciplines)
    .values({ code: E2E_STAFFING_DISC_ART_CODE, name: "هنر جایابی E2E" })
    .returning();

  const [poolUnit] = await db
    .insert(orgUnits)
    .values({
      unitCode: E2E_STAFFING_POOL_UNIT_CODE,
      name: E2E_STAFFING_POOL_UNIT_NAME,
      unitType: "admin_unit",
      isPoolUnit: true,
    })
    .returning();
  const [targetSchool] = await db
    .insert(orgUnits)
    .values({
      unitCode: E2E_STAFFING_SCHOOL_CODE,
      name: E2E_STAFFING_SCHOOL_NAME,
      unitType: "school",
      educationLevel: "متوسطه دوره اول",
      genderType: "پسرانه",
      isPoolUnit: false,
    })
    .returning();

  await db.insert(unitStaffingNeeds).values({
    academicYearId: year.id,
    orgUnitId: targetSchool.id,
    roleType: "teacher",
    teachingDisciplineId: mathDisc.id,
    requiredHours: "24.00",
  });

  const [poolTeacher] = await db
    .insert(personnel)
    .values({
      nationalCode: E2E_STAFFING_TEACHER_NATIONAL_CODE,
      firstName: "معلم",
      lastName: "جایابی E2E",
      gender: "زن",
      staffCategory: "school_staff",
      employmentStatus: "شاغل",
      currentDisciplineId: artDisc.id,
    })
    .returning();

  await db.insert(assignments).values({
    academicYearId: year.id,
    personnelId: poolTeacher.id,
    orgUnitId: poolUnit.id,
    roleType: "teacher",
    teachingDisciplineId: artDisc.id,
    obligatedHours: "24.00",
    nonObligatedHours: "0.00",
    status: "active",
  });
}

/** Removes every row the E2E setup created. */
async function teardown() {
  await removeUiCreatedPeople();

  const [unit] = await db
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(eq(orgUnits.unitCode, E2E_UNIT_CODE))
    .limit(1);
  if (unit) {
    await db.delete(assignments).where(eq(assignments.orgUnitId, unit.id));
    await db
      .delete(unitStaffingNeeds)
      .where(eq(unitStaffingNeeds.orgUnitId, unit.id));
    await db.delete(orgUnits).where(eq(orgUnits.id, unit.id));
  }

  const [person] = await db
    .select({ id: personnel.id })
    .from(personnel)
    .where(eq(personnel.nationalCode, E2E_PERSONNEL_NATIONAL_CODE))
    .limit(1);
  if (person) {
    await db.delete(assignments).where(eq(assignments.personnelId, person.id));
    await db.delete(personnel).where(eq(personnel.id, person.id));
  }

  const [adminUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, E2E_ADMIN.username), isNull(users.deletedAt)))
    .limit(1);
  if (adminUser) {
    await db.delete(sessions).where(eq(sessions.userId, adminUser.id));
    await db.delete(userRoles).where(eq(userRoles.userId, adminUser.id));
    await db.delete(users).where(eq(users.id, adminUser.id));
  }
}

const mode = process.argv[2];
if (mode === "setup" || mode === "teardown") {
  (mode === "setup" ? setup() : teardown())
    .catch((err) => {
      console.error("E2E fixture error:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
