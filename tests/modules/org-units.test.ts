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
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  createOrgUnit,
  getOrgUnitDetail,
  listOrgUnits,
  listUnitStaffingNeeds,
  restoreOrgUnit,
  softDeleteOrgUnit,
  softDeleteUnitStaffingNeed,
  updateOrgUnit,
  upsertUnitStaffingNeed,
} from "@/modules/org-units/service";

describe("org-units & staffing needs module", () => {
  const createdOrgUnitIds: string[] = [];
  const createdDisciplineIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdPersonnelIds: string[] = [];

  let eduActor: SessionUser;
  let viewerActor: SessionUser;
  let partnerActor: SessionUser;
  let currentYearId: string;
  let arabicDisciplineId: string;
  let principalPositionId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();

    const unique = Math.floor(100000 + Math.random() * 900000);
    const [u1] = await db
      .insert(users)
      .values({
        username: `edu_spec_${unique}`,
        nationalCode: `97${unique}11`,
        mobile: `09122${unique}`,
        fullName: "کارشناس آموزش آزمایشی",
        passwordHash: await hashPassword("EduSpec!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    createdUserIds.push(u1.id);

    eduActor = {
      id: u1.id,
      username: u1.username,
      nationalCode: u1.nationalCode,
      mobile: u1.mobile,
      fullName: u1.fullName,
      mustChangePassword: false,
      roleKeys: ["education_specialist"],
      permissions: ["org_units:view", "org_units:edit", "personnel:view"],
    };

    viewerActor = {
      id: u1.id,
      username: "exec_viewer",
      nationalCode: "0010350829",
      mobile: "09120000010",
      fullName: "مدیریت منطقه",
      mustChangePassword: false,
      roleKeys: ["executive"],
      permissions: ["org_units:view", "personnel:view", "reports:view"],
    };

    partnerActor = {
      id: u1.id,
      username: "finance_partner",
      nationalCode: "0077654321",
      mobile: "09120000011",
      fullName: "کارشناس مالی",
      mustChangePassword: false,
      roleKeys: ["partner_viewer"],
      permissions: ["personnel:view", "reports:view"],
    };

    const [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.code, "1405-1406"));
    currentYearId = year.id;

    const [arabic] = await db
      .insert(teachingDisciplines)
      .values({
        code: `ORG_TEST_AR_${unique}`,
        name: "عربی",
        aliases: ["زبان عربی"],
      })
      .returning();
    arabicDisciplineId = arabic.id;
    createdDisciplineIds.push(arabic.id);

    const [principalPos] = await db
      .select()
      .from(positionCatalog)
      .where(eq(positionCatalog.code, "principal"));
    principalPositionId = principalPos.id;
  });

  afterAll(async () => {
    if (createdOrgUnitIds.length > 0) {
      await db
        .delete(assignments)
        .where(inArray(assignments.orgUnitId, createdOrgUnitIds));
      await db
        .delete(unitStaffingNeeds)
        .where(inArray(unitStaffingNeeds.orgUnitId, createdOrgUnitIds));
      await db
        .delete(orgUnits)
        .where(inArray(orgUnits.id, createdOrgUnitIds));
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
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("auto-generates ADM-xx codes for admin units and requires explicit unitCode for schools", async () => {
    await expect(
      createOrgUnit(
        eduActor,
        {
          name: "مدرسه بدون کد",
          unitType: "school",
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    const adm1 = await createOrgUnit(
      eduActor,
      {
        name: "واحد فناوری اطلاعات اداره",
        unitType: "admin_unit",
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(adm1.id);
    expect(adm1.unitCode).toMatch(/^ADM-\d{2,}$/);

    const adm2 = await createOrgUnit(
      eduActor,
      {
        name: "واحد امور مالی اداره",
        unitType: "admin_unit",
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(adm2.id);
    expect(adm2.unitCode).toMatch(/^ADM-\d{2,}$/);
    expect(adm2.unitCode).not.toBe(adm1.unitCode);
  });

  it("creates, updates, tracks provenance & manualOverrides, and projects only requested columns", async () => {
    const uniqueCode = `۲۸۰۰${Math.floor(1000 + Math.random() * 9000)}`;
    const school = await createOrgUnit(
      eduActor,
      {
        unitCode: uniqueCode,
        name: "دبستان شهيد بهشتي",
        unitType: "school",
        province: "اداره کل مازندران",
        district: "چمستان",
        educationLevel: "ابتدایی",
        genderType: "پسرانه",
        postalCode: "۴۶۴۱۱۱۱۲۲۲",
        phone: "۰۱۱۴۴۶۶۱۲۳۴",
        studentCount: 321,
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    expect(school.name).toBe("دبستان شهید بهشتی");
    expect(school.postalCode).toBe("4641111222");
    expect(school.phone).toBe("01144661234");
    expect(school.createdBy).toBe(eduActor.id);
    expect(school.sourceMeta?.manualOverrides).toContain("name");
    expect(school.sourceMeta?.manualOverrides).not.toContain("isActive");
    expect(school.sourceMeta?.manualOverrides).not.toContain("unitType");

    const updated = await updateOrgUnit(
      eduActor,
      school.id,
      { phone: "۰۱۱۴۴۶۶۹۹۹۹", address: "چمستان، خیابان امام" },
      "127.0.0.1"
    );
    expect(updated.phone).toBe("01144669999");
    expect(updated.sourceMeta?.manualOverrides).toEqual(
      expect.arrayContaining(["name", "phone", "address"])
    );

    // Search with Arabic characters & Persian digits + allowlisted column projection
    const projected = await listOrgUnits(viewerActor, {
      search: "شهيد بهشتي",
      fields: ["unitCode", "name", "phone"],
    });
    const row = projected.items.find((item) => item.id === school.id);
    expect(row).toBeDefined();
    expect(Object.keys(row!).sort()).toEqual(["id", "name", "phone", "unitCode"]);

    const detail = await getOrgUnitDetail(viewerActor, school.id);
    expect(detail.createdByName).toBe(eduActor.fullName);
    expect(detail.updatedByName).toBe(eduActor.fullName);

    const recentAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, school.id))
      .orderBy(desc(auditLogs.createdAt));
    expect(recentAudits.some((a) => a.action === "org_unit.create")).toBe(true);
    expect(recentAudits.some((a) => a.action === "org_unit.update")).toBe(true);
  });

  it("supports soft-delete, duplicate unitCode recreation, and conflict-checked restore", async () => {
    const code = `DEL-${Math.floor(10000 + Math.random() * 90000)}`;
    const first = await createOrgUnit(
      eduActor,
      { unitCode: code, name: "مدرسه اول", unitType: "school" },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(first.id);

    await softDeleteOrgUnit(eduActor, first.id, "127.0.0.1");

    const listAfterDelete = await listOrgUnits(viewerActor, { search: code });
    expect(listAfterDelete.items.some((i) => i.id === first.id)).toBe(false);

    // Recreate with same unitCode
    const second = await createOrgUnit(
      eduActor,
      { unitCode: code, name: "مدرسه دوم", unitType: "school" },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(second.id);

    // Restoring first while second is active -> ConflictError
    await expect(
      restoreOrgUnit(eduActor, first.id, "127.0.0.1")
    ).rejects.toThrow(ConflictError);

    // Soft-delete second -> restore first succeeds
    await softDeleteOrgUnit(eduActor, second.id, "127.0.0.1");
    const restored = await restoreOrgUnit(eduActor, first.id, "127.0.0.1");
    expect(restored.deletedAt).toBeNull();
  });

  it("blocks archiving a unit with active hours, then allows it after cleanup", async () => {
    const code = `GUARD-${Math.floor(10000 + Math.random() * 90000)}`;
    const school = await createOrgUnit(
      eduActor,
      { unitCode: code, name: "مدرسه محافظت بایگانی", unitType: "school" },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    // Current-year staffing need blocks archiving.
    const need = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "principal",
        requiredHours: 36,
      },
      "127.0.0.1"
    );
    await expect(
      softDeleteOrgUnit(eduActor, school.id, "127.0.0.1")
    ).rejects.toThrow(ConflictError);

    const [stillActive] = await db
      .select({ deletedAt: orgUnits.deletedAt })
      .from(orgUnits)
      .where(eq(orgUnits.id, school.id));
    expect(stillActive.deletedAt).toBeNull();

    await softDeleteUnitStaffingNeed(eduActor, need.id, "127.0.0.1");

    // Active assignment blocks archiving too.
    const unique = Math.floor(100000 + Math.random() * 900000);
    const [person] = await db
      .insert(personnel)
      .values({
        nationalCode: `96${unique}22`,
        firstName: "آزمون",
        lastName: "بایگانی",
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
        obligatedHours: "12.00",
      })
      .returning();

    await expect(
      softDeleteOrgUnit(eduActor, school.id, "127.0.0.1")
    ).rejects.toThrow(ConflictError);

    await db
      .update(assignments)
      .set({ status: "ended" })
      .where(eq(assignments.id, assignment.id));

    await softDeleteOrgUnit(eduActor, school.id, "127.0.0.1");
    const [archived] = await db
      .select({ deletedAt: orgUnits.deletedAt })
      .from(orgUnits)
      .where(eq(orgUnits.id, school.id));
    expect(archived.deletedAt).not.toBeNull();
  });

  it("manages hour-based unit staffing needs and validates discipline requirements", async () => {
    const code = `NEED-${Math.floor(10000 + Math.random() * 90000)}`;
    const school = await createOrgUnit(
      eduActor,
      { unitCode: code, name: "دبیرستان نیاز", unitType: "school" },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    // Teacher without discipline -> ValidationError
    await expect(
      upsertUnitStaffingNeed(
        eduActor,
        {
          academicYearId: currentYearId,
          orgUnitId: school.id,
          roleType: "teacher",
          requiredHours: 24,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    // Valid teacher need + idempotent update
    const need1 = await upsertUnitStaffingNeed(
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
    expect(need1.requiredHours).toBe("24.00");

    const need1Updated = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "teacher",
        teachingDisciplineId: arabicDisciplineId,
        requiredHours: 30,
      },
      "127.0.0.1"
    );
    expect(need1Updated.id).toBe(need1.id);
    expect(need1Updated.requiredHours).toBe("30.00");

    // Non-teaching position need using positionId from position_catalog
    const needPrincipal = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        positionId: principalPositionId,
        requiredHours: 36,
        requiredHeadcount: 1,
      },
      "127.0.0.1"
    );
    expect(needPrincipal.roleType).toBe("principal");
    expect(needPrincipal.teachingDisciplineId).toBeNull();

    const needs = await listUnitStaffingNeeds(
      viewerActor,
      school.id,
      currentYearId
    );
    expect(needs).toHaveLength(2);

    // Simultaneous distinct vice-principal positions in the same school (educational + executive)
    const allPos = await db.select().from(positionCatalog);
    const vpEdu = allPos.find((p) => p.code === "vice_principal_edu")!;
    const vpExec = allPos.find((p) => p.code === "vice_principal_exec")!;

    await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        positionId: vpEdu.id,
        requiredHours: 36,
      },
      "127.0.0.1"
    );
    await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        positionId: vpExec.id,
        requiredHours: 36,
      },
      "127.0.0.1"
    );

    const needsWithBothVps = await listUnitStaffingNeeds(
      viewerActor,
      school.id,
      currentYearId
    );
    expect(needsWithBothVps).toHaveLength(4);

    // ILIKE wildcard characters (% and _) must be escaped in search
    const wildcardSearch = await listOrgUnits(viewerActor, {
      search: "____%",
    });
    expect(wildcardSearch.items.some((i) => i.id === school.id)).toBe(false);

    await softDeleteUnitStaffingNeed(eduActor, needPrincipal.id, "127.0.0.1");
    const afterDel = await listUnitStaffingNeeds(
      viewerActor,
      school.id,
      currentYearId
    );
    expect(afterDel).toHaveLength(3);

    // Calling upsertUnitStaffingNeed with roleType="principal" (without positionId)
    // and then with explicit principalPositionId must resolve to the same single row
    const principalByRole = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "principal",
        requiredHours: 36,
      },
      "127.0.0.1"
    );
    const principalByPos = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        positionId: principalPositionId,
        requiredHours: 40,
      },
      "127.0.0.1"
    );
    expect(principalByPos.id).toBe(principalByRole.id);
    expect(principalByPos.requiredHours).toBe("40.00");
  });

  it("supports multiple HRM staffing need rows with distinct externalKeys and filters by governance/subtype", async () => {
    const unique = Math.floor(10000 + Math.random() * 90000);
    const extUnitId = "11111111-2222-4333-8444-555555555555";
    const school = await createOrgUnit(
      eduActor,
      {
        externalKey: extUnitId,
        unitCode: `EXT-${unique}`,
        parentUnitCode: "1286",
        name: "مدرسه تراز آزمایشی",
        unitType: "school",
        unitSubtype: "مدرسه",
        modality: "عادی",
        subShiftType: "ثابت صبح",
        governanceType: "دولتی",
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    const detail = await getOrgUnitDetail(viewerActor, school.id);
    expect(detail.externalKey).toBe(extUnitId);
    expect(detail.parentUnitCode).toBe("1286");
    expect(detail.unitSubtype).toBe("مدرسه");
    expect(detail.modality).toBe("عادی");
    expect(detail.subShiftType).toBe("ثابت صبح");

    const filtered = await listOrgUnits(viewerActor, {
      search: `EXT-${unique}`,
      governanceType: "دولتی",
      unitSubtype: "مدرسه",
    });
    expect(filtered.items.some((i) => i.id === school.id)).toBe(true);

    // Two HRM rules for the exact same (unit, role, discipline) coexist via externalKey
    const r1 = await upsertUnitStaffingNeed(
      eduActor,
      {
        externalKey: `HRM-RULE-${unique}-A`,
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "parvareshi_trainer",
        requiredHours: 24,
        notes: "کد 990",
      },
      "127.0.0.1"
    );
    const r2 = await upsertUnitStaffingNeed(
      eduActor,
      {
        externalKey: `HRM-RULE-${unique}-B`,
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "parvareshi_trainer",
        requiredHours: 6,
        notes: "کد 980",
      },
      "127.0.0.1"
    );
    expect(r2.id).not.toBe(r1.id);

    // Re-upserting the same externalKey updates in place
    const r1Updated = await upsertUnitStaffingNeed(
      eduActor,
      {
        externalKey: `HRM-RULE-${unique}-A`,
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "parvareshi_trainer",
        requiredHours: 18,
      },
      "127.0.0.1"
    );
    expect(r1Updated.id).toBe(r1.id);
    expect(r1Updated.requiredHours).toBe("18.00");

    // A manual row (no externalKey) coexists cleanly without touching HRM rows
    const manual = await upsertUnitStaffingNeed(
      eduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: school.id,
        roleType: "parvareshi_trainer",
        requiredHours: 4,
      },
      "127.0.0.1"
    );
    expect(manual.id).not.toBe(r1.id);
    expect(manual.id).not.toBe(r2.id);

    const allNeeds = await listUnitStaffingNeeds(
      viewerActor,
      school.id,
      currentYearId
    );
    expect(allNeeds).toHaveLength(3);
    expect(allNeeds.find((n) => n.id === r1.id)?.externalKey).toBe(
      `HRM-RULE-${unique}-A`
    );
  });

  it("only records actually changed fields in manualOverrides on updateOrgUnit", async () => {
    const unique = Math.floor(10000 + Math.random() * 90000);
    const school = await createOrgUnit(
      eduActor,
      {
        unitCode: `DIFF-${unique}`,
        name: "مدرسه بررسی تغییر",
        unitType: "school",
        phone: "01144662211",
        governanceType: "دولتی",
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(school.id);

    // Strip initial manualOverrides to simulate an imported unit
    await db
      .update(orgUnits)
      .set({ sourceMeta: { sourceType: "automated_connector", manualOverrides: [] } })
      .where(eq(orgUnits.id, school.id));

    // Re-submit same name/phone/governanceType, only changing address
    const updated = await updateOrgUnit(
      eduActor,
      school.id,
      {
        name: "مدرسه بررسی تغییر",
        phone: "01144662211",
        governanceType: "دولتی",
        address: "خیابان جدید",
      },
      "127.0.0.1"
    );

    expect(updated.sourceMeta?.manualOverrides).toEqual(["address"]);

    // Submitting completely identical values leaves manualOverrides untouched
    const noop = await updateOrgUnit(
      eduActor,
      school.id,
      {
        name: "مدرسه بررسی تغییر",
        phone: "01144662211",
        address: "خیابان جدید",
      },
      "127.0.0.1"
    );
    expect(noop.sourceMeta?.manualOverrides).toEqual(["address"]);
  });

  it("enforces org_units:view and org_units:edit RBAC permissions", async () => {
    await expect(listOrgUnits(partnerActor)).rejects.toThrow(ForbiddenError);
    await expect(
      createOrgUnit(
        viewerActor,
        { unitCode: "FORBID-1", name: "غیرمجاز", unitType: "school" },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);
  });
});
