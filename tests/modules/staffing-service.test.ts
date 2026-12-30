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
  personnelQualifiedDisciplines,
  teachingDisciplines,
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { ConflictError } from "@/core/rbac/permissions";
import {
  createOrgUnit,
  softDeleteOrgUnit,
  upsertUnitStaffingNeed,
} from "@/modules/org-units/service";
import {
  createAssignment,
  promoteDraftAssignments,
  transferOrMoveAssignment,
} from "@/modules/personnel/assignment-service";
import {
  addQualifiedDiscipline,
  softDeletePersonnel,
} from "@/modules/personnel/personnel-service";
import { getDashboardStats } from "@/modules/reporting/dashboard-stats";
import { executeReport } from "@/modules/reporting/query-engine";
import { getStaffingWorkbenchData } from "@/modules/staffing/service";

describe("staffing workbench DB workflows", () => {
  const createdUserIds: string[] = [];
  const createdUnitIds: string[] = [];
  const createdPersonnelIds: string[] = [];
  const createdDisciplineIds: string[] = [];

  let actor: SessionUser;
  let currentYearId: string;
  let mathDiscId: string;
  let physicsDiscId: string;
  let poolUnitId: string;
  let schoolId: string;
  let teacherId: string;
  let poolAssignmentId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();
    const unique = Math.floor(100000 + Math.random() * 900000);

    const [u] = await db
      .insert(users)
      .values({
        username: `staffing_spec_${unique}`,
        nationalCode: `94${unique}11`,
        mobile: `09144${unique}`,
        fullName: "کارشناس جایابی آزمایشی",
        passwordHash: await hashPassword("Staffing!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    createdUserIds.push(u.id);
    actor = {
      id: u.id,
      username: u.username,
      nationalCode: u.nationalCode,
      mobile: u.mobile,
      fullName: u.fullName,
      mustChangePassword: false,
      roleKeys: ["super_admin"],
      permissions: [
        "org_units:view",
        "org_units:edit",
        "personnel:view",
        "personnel:edit",
        "reports:view",
        "reports:export",
      ],
    };

    const [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.isCurrent, true))
      .limit(1);
    currentYearId = year.id;

    const [math] = await db
      .insert(teachingDisciplines)
      .values({ code: `STF_M_${unique}`, name: "ریاضی جایابی" })
      .returning();
    const [physics] = await db
      .insert(teachingDisciplines)
      .values({ code: `STF_P_${unique}`, name: "فیزیک جایابی" })
      .returning();
    mathDiscId = math.id;
    physicsDiscId = physics.id;
    createdDisciplineIds.push(math.id, physics.id);

    const poolUnit = await createOrgUnit(actor, {
      unitCode: `STFP-${unique}`,
      name: "واحد استخر آزمایشی",
      unitType: "admin_unit",
      isPoolUnit: true,
    });
    poolUnitId = poolUnit.id;
    createdUnitIds.push(poolUnitId);

    const school = await createOrgUnit(actor, {
      unitCode: `STFS-${unique}`,
      name: "دبیرستان پسرانه آزمایشی",
      unitType: "school",
      educationLevel: "متوسطه دوره اول",
      genderType: "پسرانه",
      isPoolUnit: false,
    });
    schoolId = school.id;
    createdUnitIds.push(schoolId);

    await upsertUnitStaffingNeed(actor, {
      academicYearId: currentYearId,
      orgUnitId: schoolId,
      roleType: "teacher",
      teachingDisciplineId: mathDiscId,
      requiredHours: 24,
    });

    const [teacher] = await db
      .insert(personnel)
      .values({
        nationalCode: `95${unique}22`,
        firstName: "رضا",
        lastName: "آزمایشی",
        gender: "مرد",
        staffCategory: "school_staff",
        employmentStatus: "شاغل",
        currentDisciplineId: physicsDiscId,
      })
      .returning();
    teacherId = teacher.id;
    createdPersonnelIds.push(teacherId);

    const poolAsg = await createAssignment(actor, {
      academicYearId: currentYearId,
      personnelId: teacherId,
      orgUnitId: poolUnitId,
      roleType: "teacher",
      teachingDisciplineId: physicsDiscId,
      obligatedHours: 24,
      nonObligatedHours: 0,
      status: "active",
    });
    poolAssignmentId = poolAsg.id;
  });

  afterAll(async () => {
    if (createdUnitIds.length > 0) {
      await db
        .delete(assignments)
        .where(inArray(assignments.orgUnitId, createdUnitIds));
      await db
        .delete(unitStaffingNeeds)
        .where(inArray(unitStaffingNeeds.orgUnitId, createdUnitIds));
      await db.delete(orgUnits).where(inArray(orgUnits.id, createdUnitIds));
    }
    if (createdPersonnelIds.length > 0) {
      await db
        .delete(personnelQualifiedDisciplines)
        .where(inArray(personnelQualifiedDisciplines.personnelId, createdPersonnelIds));
      await db
        .delete(assignments)
        .where(inArray(assignments.personnelId, createdPersonnelIds));
      await db.delete(personnel).where(inArray(personnel.id, createdPersonnelIds));
    }
    if (createdDisciplineIds.length > 0) {
      await db
        .delete(teachingDisciplines)
        .where(inArray(teachingDisciplines.id, createdDisciplineIds));
    }
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("keeps drafts out of official dashboard and balance reports, supports transfer, qualify, archive guard, and promote", async () => {
    const dashBefore = await getDashboardStats(actor);
    const schoolBalanceBefore = await executeReport(actor, {
      dataset: "school_staffing_balance",
      filters: [{ field: "org_unit_id", operator: "eq", value: schoolId }],
    });
    expect(schoolBalanceBefore.rows[0]?.balance_hours).toBe(-24);

    // Workbench detects manual pool teacher with base 24 hours available to transfer.
    const wbInitial = await getStaffingWorkbenchData(actor, {
      academicYearId: currentYearId,
    });
    const cand = wbInitial.candidates.find((c) => c.id === teacherId);
    expect(cand?.isPoolMember).toBe(true);
    expect(cand?.poolSource).toBe("manual");
    expect(cand?.obligatedTarget).toBe(24);
    expect(cand?.isTargetEstimated).toBe(true);
    expect(cand?.availableHoursOfficial).toBe(24);

    const slot = wbInitial.openSlots.find((s) => s.orgUnitId === schoolId);
    expect(slot?.officialShortageHours).toBe(24);
    expect(slot?.simulatedShortageHours).toBe(24);

    // Transfer 12h from pool to school as draft (deferred: official active source stays untouched until promotion!).
    const moved = await transferOrMoveAssignment(actor, {
      sourceAssignmentId: poolAssignmentId,
      targetOrgUnitId: schoolId,
      roleType: "teacher",
      teachingDisciplineId: mathDiscId,
      obligatedHours: 12,
      nonObligatedHours: 0,
      targetStatus: "draft",
      sourceDepletedStatus: "transferred",
    });
    expect(Number(moved.source.obligatedHours)).toBe(24);
    expect(moved.source.status).toBe("active");
    expect(moved.target.status).toBe("draft");

    // Official dashboard (schools AND admin pool) & balance report must NOT change while transfer is draft!
    const dashDuringDraft = await getDashboardStats(actor);
    expect(dashDuringDraft.staffing?.schools.assignedHours).toBe(
      dashBefore.staffing?.schools.assignedHours
    );
    expect(dashDuringDraft.staffing?.adminUnits.assignedHours).toBe(
      dashBefore.staffing?.adminUnits.assignedHours
    );
    const schoolBalanceDuringDraft = await executeReport(actor, {
      dataset: "school_staffing_balance",
      filters: [{ field: "org_unit_id", operator: "eq", value: schoolId }],
    });
    expect(schoolBalanceDuringDraft.rows[0]?.balance_hours).toBe(-24);

    // Workbench shows official shortage = 24, simulated shortage = 12, pool still 24 active, simulated free = 12.
    const wbDuringDraft = await getStaffingWorkbenchData(actor, {
      academicYearId: currentYearId,
    });
    const slotAfterDraft = wbDuringDraft.openSlots.find((s) => s.orgUnitId === schoolId);
    expect(slotAfterDraft?.officialShortageHours).toBe(24);
    expect(slotAfterDraft?.simulatedShortageHours).toBe(12);
    expect(slotAfterDraft?.draftAssignedHours).toBe(12);

    const candDuringDraft = wbDuringDraft.candidates.find((c) => c.id === teacherId);
    expect(candDuringDraft?.poolActiveObligated).toBe(24);
    expect(candDuringDraft?.assignedDraftObligated).toBe(12);
    expect(candDuringDraft?.availableHoursSimulated).toBe(12);

    // Over-promising more than the remaining 12h in drafts is rejected.
    await expect(
      transferOrMoveAssignment(actor, {
        sourceAssignmentId: poolAssignmentId,
        targetOrgUnitId: schoolId,
        roleType: "teacher",
        teachingDisciplineId: mathDiscId,
        obligatedHours: 16,
        nonObligatedHours: 0,
        targetStatus: "draft",
        sourceDepletedStatus: "transferred",
      })
    ).rejects.toThrow();

    // Qualification helper is idempotent.
    const qual1 = await addQualifiedDiscipline(actor, teacherId, mathDiscId);
    const qual2 = await addQualifiedDiscipline(actor, teacherId, mathDiscId);
    expect(qual1.added).toBe(true);
    expect(qual2.added).toBe(false);

    // Archive guards reject entities holding draft/active assignments.
    await expect(softDeleteOrgUnit(actor, schoolId)).rejects.toThrow(ConflictError);
    await expect(softDeletePersonnel(actor, teacherId)).rejects.toThrow(ConflictError);

    // Promote draft -> active atomically decrements active source (24 -> 12) and sets decree number.
    const promoted = await promoteDraftAssignments(actor, {
      items: [{ id: moved.target.id, decreeNumber: "1405-DRAFT-OK" }],
    });
    expect(promoted[0].status).toBe("active");
    expect(promoted[0].decreeNumber).toBe("1405-DRAFT-OK");

    const wbAfterPromote = await getStaffingWorkbenchData(actor, {
      academicYearId: currentYearId,
    });
    expect(
      wbAfterPromote.candidates.find((c) => c.id === teacherId)?.poolActiveObligated
    ).toBe(12);

    // Promoting again rejects because it is no longer a draft.
    await expect(
      promoteDraftAssignments(actor, { items: [{ id: moved.target.id }] })
    ).rejects.toThrow(ConflictError);

    // Now official school balance reflects the promoted 12h!
    const schoolBalanceAfterPromote = await executeReport(actor, {
      dataset: "school_staffing_balance",
      filters: [{ field: "org_unit_id", operator: "eq", value: schoolId }],
    });
    expect(schoolBalanceAfterPromote.rows[0]?.balance_hours).toBe(-12);

    // Move remaining 12h out of pool -> source marked transferred.
    const movedRest = await transferOrMoveAssignment(actor, {
      sourceAssignmentId: poolAssignmentId,
      targetOrgUnitId: schoolId,
      roleType: "teacher",
      teachingDisciplineId: mathDiscId,
      obligatedHours: 12,
      nonObligatedHours: 0,
      targetStatus: "active",
      sourceDepletedStatus: "transferred",
    });
    expect(Number(movedRest.source.obligatedHours)).toBe(0);
    expect(movedRest.source.status).toBe("transferred");
  });

  it("strips reserved transfer keys on manual assignment create and rejects chained draft transfers", async () => {
    const spoofed = await createAssignment(actor, {
      academicYearId: currentYearId,
      personnelId: teacherId,
      orgUnitId: poolUnitId,
      roleType: "teacher",
      teachingDisciplineId: physicsDiscId,
      obligatedHours: 10,
      nonObligatedHours: 0,
      status: "active",
      extraData: {
        transferFromAssignmentId: "00000000-0000-4000-8000-000000000001",
        transferFromOrgUnitId: schoolId,
        sourceDepletedStatus: "ended",
        note: "kept",
      },
    });
    expect(spoofed.extraData).toEqual({ note: "kept" });

    const firstDraft = await transferOrMoveAssignment(actor, {
      sourceAssignmentId: spoofed.id,
      targetOrgUnitId: schoolId,
      roleType: "teacher",
      teachingDisciplineId: mathDiscId,
      obligatedHours: 4,
      nonObligatedHours: 0,
      targetStatus: "draft",
      sourceDepletedStatus: "transferred",
    });

    await expect(
      transferOrMoveAssignment(actor, {
        sourceAssignmentId: firstDraft.target.id,
        targetOrgUnitId: poolUnitId,
        roleType: "teacher",
        teachingDisciplineId: mathDiscId,
        obligatedHours: 2,
        nonObligatedHours: 0,
        targetStatus: "draft",
        sourceDepletedStatus: "transferred",
      })
    ).rejects.toThrow();

    // Cross-personnel source pointer corrupted directly in DB must be rejected at promotion.
    await db
      .update(assignments)
      .set({
        extraData: {
          transferFromAssignmentId: poolAssignmentId,
          sourceDepletedStatus: "transferred",
        },
      })
      .where(eq(assignments.id, firstDraft.target.id));

    const [otherTeacher] = await db
      .insert(personnel)
      .values({
        nationalCode: `96${Math.floor(100000 + Math.random() * 900000)}33`,
        firstName: "علی",
        lastName: "متفرقه",
        gender: "مرد",
        staffCategory: "school_staff",
        employmentStatus: "شاغل",
      })
      .returning();
    createdPersonnelIds.push(otherTeacher.id);

    const [crossDraft] = await db
      .insert(assignments)
      .values({
        academicYearId: currentYearId,
        personnelId: otherTeacher.id,
        orgUnitId: schoolId,
        roleType: "teacher",
        teachingDisciplineId: mathDiscId,
        obligatedHours: "2.00",
        nonObligatedHours: "0.00",
        status: "draft",
        extraData: {
          transferFromAssignmentId: spoofed.id,
          sourceDepletedStatus: "transferred",
        },
      })
      .returning();

    await expect(
      promoteDraftAssignments(actor, { items: [{ id: crossDraft.id }] })
    ).rejects.toThrow();
  });
});
