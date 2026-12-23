import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  ingestionRuns,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { ForbiddenError, ValidationError } from "@/core/rbac/permissions";
import {
  detectHrmJsonFormat,
  importOrgUnitsFromJson,
  previewOrgUnitImport,
} from "@/modules/ingestion/org-unit-import-service";

describe("org-unit bulk JSON import service", () => {
  const unique = Math.floor(100000 + Math.random() * 900000);
  const unitCodeActive = `98${String(unique).slice(0, 6)}`;
  const unitCodeInactive = `97${String(unique).slice(0, 6)}`;
  const unitExtActive = `aaaaaaaa-bbbb-4ccc-8ddd-${String(unique).padStart(12, "0")}`;
  const unitExtInactive = `bbbbbbbb-cccc-4ddd-8eee-${String(unique).padStart(12, "0")}`;

  const createdUnitIds: string[] = [];
  const createdPersonnelIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdRunIds: string[] = [];
  const createdPositionIds: string[] = [];
  const createdDisciplineIds: string[] = [];

  let editor: SessionUser;
  let viewer: SessionUser;
  let yearId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();
    const [u] = await db
      .insert(users)
      .values({
        username: `ou_imp_${unique}`,
        nationalCode: `95${unique}12`,
        mobile: `09123${unique}`,
        fullName: "کاربر ورود واحدها",
        passwordHash: await hashPassword("Import!2026"),
        mustChangePassword: false,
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
      roleKeys: ["education_specialist"],
      permissions: ["org_units:view", "org_units:edit"],
    };
    viewer = {
      ...editor,
      permissions: ["org_units:view"],
    };

    const [year] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.code, "1405-1406"));
    yearId = year.id;

    // Seed one matched personnel with personnelCode matching EmployeesID
    const matchedPersonnelCode = `88${String(unique).slice(0, 6)}`;
    const existingPerson = await db
      .select({ id: personnel.id })
      .from(personnel)
      .where(eq(personnel.nationalCode, "0010350829"))
      .limit(1);
    if (existingPerson.length === 0) {
      const [p] = await db
        .insert(personnel)
        .values({
          nationalCode: "0010350829",
          personnelCode: matchedPersonnelCode,
          firstName: "زهرا",
          lastName: "احمدی",
        })
        .returning();
      createdPersonnelIds.push(p.id);
    } else {
      await db
        .update(personnel)
        .set({ personnelCode: matchedPersonnelCode })
        .where(eq(personnel.id, existingPerson[0].id));
    }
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
        .delete(personnel)
        .where(inArray(personnel.id, createdPersonnelIds));
    }
    if (createdRunIds.length > 0) {
      await db
        .delete(ingestionRuns)
        .where(inArray(ingestionRuns.id, createdRunIds));
    }
    if (createdPositionIds.length > 0) {
      await db
        .delete(positionCatalog)
        .where(inArray(positionCatalog.id, createdPositionIds));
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

  it("detects both HRM JSON formats and rejects invalid payloads", () => {
    expect(detectHrmJsonFormat({ items: [] })).toBe("org_units_raw");
    expect(detectHrmJsonFormat({ units: [] })).toBe("units_full");
    expect(() => detectHrmJsonFormat({})).toThrow(ValidationError);
    expect(() => detectHrmJsonFormat(null)).toThrow(ValidationError);
  });

  it("enforces org_units:edit RBAC on preview and commit", async () => {
    await expect(
      previewOrgUnitImport(viewer, { payload: { items: [] } })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      importOrgUnitsFromJson(viewer, { payload: { items: [] } })
    ).rejects.toThrow(ForbiddenError);
  });

  it("imports org_units_raw then enriches with units_full without losing metadata or manualOverrides", async () => {
    const rawPayload = {
      items: [
        {
          Key: unitExtActive,
          Code: Number(unitCodeActive),
          ParentCode: 1286,
          Desc: "دبستان آزمون ورود",
          Active: true,
          OrgTypeAlias: "School",
          OrgTypeDesc: "مدرسه",
          ProvinceDesc: "مازندران",
          RegionDesc: "چمستان",
          EducationalPeriodDesc: "ابتدایی",
          EduUnitModalityDesc: "عادی",
          SchoolGenderValue: "پسرانه",
          ShiftTypeValue: "اول",
          SubShiftTypeValue: "ثابت صبح",
          Location: "داخلی-شهری",
          DependencyTypeValue: "مستقل",
          RunTypeEduUnitDesc: "دولتی",
          Grade: 2,
          ComplexTypeValue: "غیر مجتمع",
          Old_NetStudentsCount: 150,
          Old_StudentsCount: 170,
          Old_CagesCount: 1,
        },
        {
          Key: unitExtInactive,
          Code: Number(unitCodeInactive),
          Desc: "واحد غیرفعال آزمون",
          Active: false,
          OrgTypeAlias: "Educational Group",
          OrgTypeDesc: "گروه های آموزشی",
          RunTypeEduUnitDesc: "دولتی",
        },
      ],
    };

    const previewActiveOnly = await previewOrgUnitImport(editor, {
      payload: rawPayload,
      scope: "active_only",
    });
    expect(previewActiveOnly.format).toBe("org_units_raw");
    expect(previewActiveOnly.totalUnits).toBe(1);
    expect(previewActiveOnly.newUnitsCount).toBe(1);

    const rawOutcome = await importOrgUnitsFromJson(
      editor,
      {
        filename: "org-units-raw.json",
        payload: rawPayload,
        scope: "all",
      },
      "127.0.0.1"
    );
    createdRunIds.push(rawOutcome.runId);
    expect(rawOutcome.unitsInserted).toBe(2);

    const insertedUnits = await db
      .select()
      .from(orgUnits)
      .where(inArray(orgUnits.unitCode, [unitCodeActive, unitCodeInactive]));
    for (const u of insertedUnits) createdUnitIds.push(u.id);
    const activeUnit = insertedUnits.find((u) => u.unitCode === unitCodeActive)!;
    const inactiveUnit = insertedUnits.find(
      (u) => u.unitCode === unitCodeInactive
    )!;
    expect(activeUnit.unitType).toBe("school");
    expect(activeUnit.studentCount).toBe(150);
    expect(activeUnit.studentCountTotal).toBe(170);
    expect(activeUnit.workshopCount).toBe(1);
    expect(inactiveUnit.unitType).toBe("admin_unit");
    expect(inactiveUnit.isActive).toBe(false);

    // Simulate manual override on active unit name
    await db
      .update(orgUnits)
      .set({
        name: "نام اصلاح‌شده دستی",
        sourceMeta: {
          sourceType: "manual",
          manualOverrides: ["name"],
        },
      })
      .where(eq(orgUnits.id, activeUnit.id));

    // Track pre-existing catalogs so afterAll only deletes newly created test ones
    const posBefore = new Set(
      (await db.select({ id: positionCatalog.id }).from(positionCatalog)).map(
        (r) => r.id
      )
    );
    const discBefore = new Set(
      (
        await db
          .select({ id: teachingDisciplines.id })
          .from(teachingDisciplines)
      ).map((r) => r.id)
    );

    const posTitle = `سرپرست تست ${unique}`;
    const groupName = `گروه تست ${unique}`;
    const fullPayload = {
      units: [
        {
          key: unitExtActive,
          code: unitCodeActive,
          desc: "نام جدید از سامانه",
          active: true,
          periodDesc: "ابتدایی",
          needHours: {
            entities: [
              {
                Key: Number(`71${String(unique).slice(0, 6)}1`),
                OrgPositionDescription: posTitle,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupName,
                TeachingGroupKey: Number(`99${String(unique).slice(0, 4)}`),
                Hours: 40,
                NeedHoursUnitsDescription: "کد 1260",
              },
              {
                Key: Number(`71${String(unique).slice(0, 6)}2`),
                OrgPositionDescription: posTitle,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupName,
                Hours: 12,
                NeedHoursUnitsDescription: "کد 9999",
              },
              {
                Key: Number(`71${String(unique).slice(0, 6)}3`),
                OrgPositionDescription: posTitle,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupName,
                Hours: 0,
                NeedHoursUnitsDescription: "این نیاز اصلاح شده است.",
              },
            ],
          },
          signifDetails: {
            entities: [
              {
                Key: Number(`81${String(unique).slice(0, 6)}1`),
                // Username in HRM is the registrar/operator account, NOT the employee's code
                Username: "0010350837",
                EmployeesID: Number(`88${String(unique).slice(0, 6)}`),
                Name: "زهرا",
                LastName: "احمدی",
                OrgPositionDescription: posTitle,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupName,
                TeachingHourTypeCode: 1,
                Hours: 18,
                SignificationHeaderKey: 55501,
              },
              {
                Key: Number(`81${String(unique).slice(0, 6)}2`),
                Username: "operator_abc",
                EmployeesID: Number(`88${String(unique).slice(0, 6)}`),
                Name: "زهرا",
                LastName: "احمدی",
                OrgPositionDescription: posTitle,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupName,
                TeachingHourTypeCode: 2,
                Hours: 6,
              },
              {
                Key: Number(`81${String(unique).slice(0, 6)}3`),
                Username: "0010350829",
                EmployeesID: null,
                Name: "ناقص",
                LastName: "کدپرسنلی",
                OrgPositionDescription: posTitle,
                TeachingHourTypeCode: 1,
                Hours: 4,
              },
              {
                Key: Number(`81${String(unique).slice(0, 6)}4`),
                Username: "0010350829",
                EmployeesID: 77776666,
                Name: "ناموجود",
                LastName: "درپرسنل",
                OrgPositionDescription: posTitle,
                TeachingHourTypeCode: 1,
                Hours: 8,
              },
            ],
          },
        },
      ],
    };

    const preview = await previewOrgUnitImport(editor, {
      payload: fullPayload,
      academicYearId: yearId,
    });
    expect(preview.format).toBe("units_full");
    expect(preview.acceptedNeedRows).toBe(2);
    expect(preview.skippedZeroNeedRows).toBe(1);
    expect(preview.matchedSignifRows).toBe(2);
    expect(preview.unmatchedSignifRows).toBe(1);
    expect(preview.missingPersonnelCodeSignifRows).toBe(1);

    const fullOutcome = await importOrgUnitsFromJson(
      editor,
      {
        filename: "all-units-full.json",
        payload: fullPayload,
        academicYearId: yearId,
      },
      "127.0.0.1"
    );
    createdRunIds.push(fullOutcome.runId);

    for (const p of await db.select({ id: positionCatalog.id }).from(positionCatalog)) {
      if (!posBefore.has(p.id)) createdPositionIds.push(p.id);
    }
    for (const d of await db.select({ id: teachingDisciplines.id }).from(teachingDisciplines)) {
      if (!discBefore.has(d.id)) createdDisciplineIds.push(d.id);
    }

    expect(fullOutcome.needsInserted).toBe(2);
    expect(fullOutcome.needsZeroSkipped).toBe(1);
    expect(fullOutcome.assignmentsInserted).toBe(2);
    expect(fullOutcome.assignmentsUnmatched).toBe(1);
    expect(fullOutcome.assignmentsMissingPersonnelCode).toBe(1);

    // Rich metadata & manualOverride on name must be preserved
    const [reloaded] = await db
      .select()
      .from(orgUnits)
      .where(eq(orgUnits.id, activeUnit.id));
    expect(reloaded.name).toBe("نام اصلاح‌شده دستی");
    expect(reloaded.governanceType).toBe("دولتی");
    expect(reloaded.workshopCount).toBe(1);

    // Re-importing the exact same payload must be idempotent (0 inserts, 0 updates)
    const rerun = await importOrgUnitsFromJson(
      editor,
      {
        filename: "all-units-full.json",
        payload: fullPayload,
        academicYearId: yearId,
      },
      "127.0.0.1"
    );
    createdRunIds.push(rerun.runId);
    expect(rerun.needsInserted).toBe(0);
    expect(rerun.needsUpdated).toBe(0);
    expect(rerun.needsSkipped).toBe(2);
    expect(rerun.assignmentsInserted).toBe(0);
    expect(rerun.assignmentsUpdated).toBe(0);
    expect(rerun.assignmentsSkipped).toBe(2);

    // Verify both obligated and non-obligated hours mapped accurately
    const savedAssignments = await db
      .select()
      .from(assignments)
      .where(eq(assignments.orgUnitId, activeUnit.id));
    expect(savedAssignments).toHaveLength(2);
    expect(
      savedAssignments.map((a) => Number(a.obligatedHours)).sort((a, b) => a - b)
    ).toEqual([0, 18]);
    expect(
      savedAssignments
        .map((a) => Number(a.nonObligatedHours))
        .sort((a, b) => a - b)
    ).toEqual([0, 6]);
  });
});
