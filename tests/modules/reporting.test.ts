import { Workbook } from "@cj-tech-master/excelts";
import { and, desc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import {
  academicYears,
  assignments,
  auditLogs,
  catalogItems,
  orgUnits,
  personnel,
  personnelYearlyProfiles,
  savedReports,
  teachingDisciplines,
  unitStaffingNeeds,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import { ForbiddenError, ValidationError } from "@/core/rbac/permissions";
import { updateCatalogItem } from "@/modules/catalogs/service";
import { createOrgUnit, upsertUnitStaffingNeed } from "@/modules/org-units/service";
import {
  createAssignment,
  createPersonnel,
  upsertPersonnelYearlyProfile,
} from "@/modules/personnel";
import { exportReportToExcelBuffer } from "@/modules/reporting/excel-export";
import { executeReport } from "@/modules/reporting/query-engine";
import {
  deleteSavedReport,
  listSavedReports,
  saveReportTemplate,
} from "@/modules/reporting/saved-reports";

function makeValidNationalCode(base9: number): string {
  const digits = String(base9).padStart(9, "0").split("").map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (10 - i), 0);
  const rem = sum % 11;
  const check = rem < 2 ? rem : 11 - rem;
  return `${digits.join("")}${check}`;
}

describe("dynamic report engine, hour balance datasets, saved templates & Excel export", () => {
  const unique = Math.floor(100000 + Math.random() * 900000);
  const p1NationalCode = makeValidNationalCode(710_000_000 + unique * 10 + 1);
  const p2NationalCode = makeValidNationalCode(710_000_000 + unique * 10 + 2);
  const p3NationalCode = makeValidNationalCode(710_000_000 + unique * 10 + 3);
  const createdPersonnelIds: string[] = [];
  const createdOrgUnitIds: string[] = [];
  const createdDisciplineIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdSavedReportIds: string[] = [];

  let execActor: SessionUser;
  let hrEduActor: SessionUser;
  let partnerActor: SessionUser;
  let currentYearId: string;
  let arabicId: string;

  let schoolAId: string;
  let schoolBId: string;
  let schoolCId: string;

  let pPrincipalTeacherId: string;
  let pIdleTeacherId: string;
  let pFormulaNameId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();

    const [u1] = await db
      .insert(users)
      .values({
        username: `rep_admin_${unique}`,
        nationalCode: `95${unique}11`,
        mobile: `09124${unique}`,
        fullName: "مدیر گزارش‌گیری آزمایشی",
        passwordHash: await hashPassword("RepAdmin!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    createdUserIds.push(u1.id);

    hrEduActor = {
      id: u1.id,
      username: u1.username,
      nationalCode: u1.nationalCode,
      mobile: u1.mobile,
      fullName: u1.fullName,
      mustChangePassword: false,
      roleKeys: ["super_admin"],
      permissions: [
        "org_units:view",
        "org_units:edit",
        "personnel:view",
        "personnel:edit",
        "reports:view",
        "reports:export",
        "admin:manage_users_roles",
      ],
    };

    execActor = {
      ...hrEduActor,
      roleKeys: ["executive"],
      permissions: [
        "org_units:view",
        "personnel:view",
        "reports:view",
        "reports:export",
      ],
    };

    partnerActor = {
      id: u1.id,
      username: "partner_rep",
      nationalCode: "0010350829",
      mobile: "09120000030",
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
        code: `REP_AR_${unique}`,
        name: `عربی_گزارش_${unique}`,
        aliases: [`زبان عربی_${unique}`],
      })
      .returning();
    arabicId = arabic.id;
    createdDisciplineIds.push(arabic.id);

    // School A: needs 24h Arabic, 0 assigned -> balance -24
    const sA = await createOrgUnit(
      hrEduActor,
      {
        unitCode: `REP-A-${unique}`,
        name: `دبیرستان الف ${unique}`,
        unitType: "school",
      },
      "127.0.0.1"
    );
    schoolAId = sA.id;
    createdOrgUnitIds.push(sA.id);

    await upsertUnitStaffingNeed(
      hrEduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: schoolAId,
        roleType: "teacher",
        teachingDisciplineId: arabicId,
        requiredHours: 24,
      },
      "127.0.0.1"
    );

    // School B: NO unit_staffing_needs row for Arabic, yet 12h assigned -> balance +12
    const sB = await createOrgUnit(
      hrEduActor,
      {
        unitCode: `REP-B-${unique}`,
        name: `دبیرستان ب ${unique}`,
        unitType: "school",
      },
      "127.0.0.1"
    );
    schoolBId = sB.id;
    createdOrgUnitIds.push(sB.id);

    // School C: needs 12h principal + 24h Arabic; receives 12h principal + 12h Arabic from dual-role person
    const sC = await createOrgUnit(
      hrEduActor,
      {
        unitCode: `REP-C-${unique}`,
        name: `دبیرستان ج ${unique}`,
        unitType: "school",
      },
      "127.0.0.1"
    );
    schoolCId = sC.id;
    createdOrgUnitIds.push(sC.id);

    await upsertUnitStaffingNeed(
      hrEduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: schoolCId,
        roleType: "principal",
        requiredHours: 12,
      },
      "127.0.0.1"
    );
    await upsertUnitStaffingNeed(
      hrEduActor,
      {
        academicYearId: currentYearId,
        orgUnitId: schoolCId,
        roleType: "teacher",
        teachingDisciplineId: arabicId,
        requiredHours: 24,
      },
      "127.0.0.1"
    );

    // Personnel 1: Dual-role principal (12h School C) + Arabic teacher (12h School C + 6h non-obligated School B)
    const p1 = await createPersonnel(
      hrEduActor,
      {
        nationalCode: p1NationalCode,
        firstName: "علی",
        lastName: `مدیرمعلم_${unique}`,
        defaultObligatedHours: 24,
        qualifiedRoles: ["principal", "teacher"],
        qualifiedDisciplineIds: [arabicId],
      },
      "127.0.0.1"
    );
    pPrincipalTeacherId = p1.id;
    createdPersonnelIds.push(p1.id);

    await upsertPersonnelYearlyProfile(
      hrEduActor,
      {
        academicYearId: currentYearId,
        personnelId: pPrincipalTeacherId,
        obligatedHoursTarget: 20,
        reductionReason: "تقلیل سابقه",
      },
      "127.0.0.1"
    );

    await createAssignment(
      hrEduActor,
      {
        academicYearId: currentYearId,
        personnelId: pPrincipalTeacherId,
        orgUnitId: schoolCId,
        roleType: "principal",
        obligatedHours: 12,
        nonObligatedHours: 0,
      },
      "127.0.0.1"
    );
    await createAssignment(
      hrEduActor,
      {
        academicYearId: currentYearId,
        personnelId: pPrincipalTeacherId,
        orgUnitId: schoolCId,
        roleType: "teacher",
        teachingDisciplineId: arabicId,
        obligatedHours: 12,
        nonObligatedHours: 0,
      },
      "127.0.0.1"
    );
    await createAssignment(
      hrEduActor,
      {
        academicYearId: currentYearId,
        personnelId: pPrincipalTeacherId,
        orgUnitId: schoolBId,
        roleType: "teacher",
        teachingDisciplineId: arabicId,
        obligatedHours: 6,
        nonObligatedHours: 6,
      },
      "127.0.0.1"
    );

    // Personnel 2: 0 active assignments, default 24h -> obligated_gap = -24
    const p2 = await createPersonnel(
      hrEduActor,
      {
        nationalCode: p2NationalCode,
        firstName: "زهرا",
        lastName: `بی‌ابلاغ_${unique}`,
        defaultObligatedHours: 24,
        qualifiedRoles: ["teacher"],
        qualifiedDisciplineIds: [arabicId],
      },
      "127.0.0.1"
    );
    pIdleTeacherId = p2.id;
    createdPersonnelIds.push(p2.id);

    // Personnel 3: Formula-injection payload in primaryPostTitle to test .xlsx export neutralization
    const p3 = await createPersonnel(
      hrEduActor,
      {
        nationalCode: p3NationalCode,
        firstName: "امید",
        lastName: `آزمایش_${unique}`,
        primaryPostTitle: "=CMD|' /C calc'!A0",
        defaultObligatedHours: 24,
      },
      "127.0.0.1"
    );
    pFormulaNameId = p3.id;
    createdPersonnelIds.push(p3.id);
  });

  afterAll(async () => {
    if (createdSavedReportIds.length > 0) {
      await db
        .delete(savedReports)
        .where(inArray(savedReports.id, createdSavedReportIds));
    }
    if (createdPersonnelIds.length > 0) {
      await db
        .delete(assignments)
        .where(inArray(assignments.personnelId, createdPersonnelIds));
      await db
        .delete(personnelYearlyProfiles)
        .where(inArray(personnelYearlyProfiles.personnelId, createdPersonnelIds));
      await db
        .delete(personnel)
        .where(inArray(personnel.id, createdPersonnelIds));
    }
    if (createdOrgUnitIds.length > 0) {
      await db
        .delete(unitStaffingNeeds)
        .where(inArray(unitStaffingNeeds.orgUnitId, createdOrgUnitIds));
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
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await pool.end();
  });

  it("queries assignments across schools with separate obligated and non-obligated hours", async () => {
    const res = await executeReport(
      partnerActor,
      {
        dataset: "assignments",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          { field: "teaching_discipline_id", operator: "eq", value: arabicId },
        ],
      },
      "127.0.0.1"
    );

    expect(res.rows).toHaveLength(2);
    expect(res.total).toBe(2);
    const schoolBRow = res.rows.find((r) => r.org_unit_id === schoolBId || r.obligated_hours === 6);
    expect(schoolBRow).toBeDefined();
    expect(schoolBRow?.obligated_hours).toBe(6);
    expect(schoolBRow?.non_obligated_hours).toBe(6);
    expect(schoolBRow?.total_hours).toBe(12);

    // Single-query COUNT(*) OVER() accuracy on limited page and out-of-range fallback
    const pageOne = await executeReport(
      partnerActor,
      {
        dataset: "assignments",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          { field: "teaching_discipline_id", operator: "eq", value: arabicId },
        ],
        page: 1,
        pageSize: 1,
      },
      "127.0.0.1"
    );
    expect(pageOne.rows).toHaveLength(1);
    expect(pageOne.total).toBe(2);

    const outOfRange = await executeReport(
      partnerActor,
      {
        dataset: "assignments",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          { field: "teaching_discipline_id", operator: "eq", value: arabicId },
        ],
        page: 99,
        pageSize: 1,
      },
      "127.0.0.1"
    );
    expect(outOfRange.rows).toHaveLength(0);
    expect(outOfRange.total).toBe(2);
  });

  it("keeps pagination deterministic when the sort key has ties", async () => {
    const sharedName = `مدرسه تکراری ${unique}`;
    const tieA = await createOrgUnit(
      hrEduActor,
      {
        unitCode: `TIE-A-${unique}`,
        name: sharedName,
        unitType: "school",
      },
      "127.0.0.1"
    );
    const tieB = await createOrgUnit(
      hrEduActor,
      {
        unitCode: `TIE-B-${unique}`,
        name: sharedName,
        unitType: "school",
      },
      "127.0.0.1"
    );
    createdOrgUnitIds.push(tieA.id, tieB.id);

    // Default order is by name, which is identical for both rows.
    const pageOne = await executeReport(
      execActor,
      {
        dataset: "org_units",
        filters: [
          { field: "unit_code", operator: "contains", value: `TIE-` },
        ],
        page: 1,
        pageSize: 1,
      },
      "127.0.0.1"
    );
    const pageTwo = await executeReport(
      execActor,
      {
        dataset: "org_units",
        filters: [
          { field: "unit_code", operator: "contains", value: `TIE-` },
        ],
        page: 2,
        pageSize: 1,
      },
      "127.0.0.1"
    );

    expect(pageOne.total).toBe(2);
    expect(pageOne.rows).toHaveLength(1);
    expect(pageTwo.rows).toHaveLength(1);
    expect(pageOne.rows[0].unit_code).not.toBe(pageTwo.rows[0].unit_code);
    expect(new Set([pageOne.rows[0].unit_code, pageTwo.rows[0].unit_code])).toEqual(
      new Set([tieA.unitCode, tieB.unitCode])
    );
  });

  it("computes two-way school_staffing_balance including unmet deficits, undeclared surpluses, and dual-role splits", async () => {
    const res = await executeReport(
      execActor,
      {
        dataset: "school_staffing_balance",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          {
            field: "org_unit_id",
            operator: "in",
            value: [schoolAId, schoolBId, schoolCId],
          },
        ],
      },
      "127.0.0.1"
    );

    // School A (Arabic: need 24, assigned 0 -> -24)
    const rowA = res.rows.find((r) => r.unit_code === `REP-A-${unique}`);
    expect(rowA).toMatchObject({
      required_hours: 24,
      assigned_obligated_hours: 0,
      total_assigned_hours: 0,
      balance_hours: -24,
      balance_status: "کمبود",
    });

    // School B (NO need row, yet 6+6=12h Arabic assigned -> required 0, balance +12)
    const rowB = res.rows.find((r) => r.unit_code === `REP-B-${unique}`);
    expect(rowB).toMatchObject({
      required_hours: 0,
      assigned_obligated_hours: 6,
      assigned_non_obligated_hours: 6,
      total_assigned_hours: 12,
      balance_hours: 12,
      balance_status: "مازاد",
    });

    // School C dual roles: principal (need 12, assigned 12 -> 0) and teacher Arabic (need 24, assigned 12 -> -12)
    const rowCPrincipal = res.rows.find(
      (r) => r.unit_code === `REP-C-${unique}` && r.required_hours === 12
    );
    const rowCArabic = res.rows.find(
      (r) => r.unit_code === `REP-C-${unique}` && r.required_hours === 24
    );
    expect(rowCPrincipal?.balance_hours).toBe(0);
    expect(rowCPrincipal?.balance_status).toBe("تراز");
    expect(rowCArabic?.required_hours).toBe(24);
    expect(rowCArabic?.assigned_obligated_hours).toBe(12);
    expect(rowCArabic?.balance_hours).toBe(-12);
    expect(res.columns.some((c) => c.field === "role_type")).toBe(false);

    // GROUP BY + SUM aggregation across schools by discipline
    const grouped = await executeReport(
      execActor,
      {
        dataset: "school_staffing_balance",
        columns: [
          "discipline_name",
          { field: "required_hours", aggregate: "sum", alias: "sum_req" },
          { field: "total_assigned_hours", aggregate: "sum", alias: "sum_assigned" },
        ],
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          {
            field: "org_unit_id",
            operator: "in",
            value: [schoolAId, schoolBId, schoolCId],
          },
        ],
        groupBy: ["discipline_name"],
      },
      "127.0.0.1"
    );
    const arabicGroup = grouped.rows.find((r) => r.discipline_name !== null);
    expect(grouped.total).toBe(2);
    expect(arabicGroup?.sum_req).toBe(48);
    expect(arabicGroup?.sum_assigned).toBe(24);

    // Assignments report maps status to Persian label and excludes raw role_type
    const assignmentReport = await executeReport(
      partnerActor,
      {
        dataset: "assignments",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          { field: "personnel_id", operator: "eq", value: pPrincipalTeacherId },
          { field: "status", operator: "eq", value: "active" },
        ],
      },
      "127.0.0.1"
    );
    expect(assignmentReport.columns.some((c) => c.field === "role_type")).toBe(false);
    expect(assignmentReport.rows.length).toBeGreaterThan(0);
    expect(assignmentReport.rows.every((r) => r.status === "فعال")).toBe(true);
  });

  it("computes personnel_load_balance with yearly target override, zero-assignment staff, and HAVING gap filter", async () => {
    const allLoads = await executeReport(
      partnerActor,
      {
        dataset: "personnel_load_balance",
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          {
            field: "personnel_id",
            operator: "in",
            value: [pPrincipalTeacherId, pIdleTeacherId],
          },
        ],
      },
      "127.0.0.1"
    );

    const p1Row = allLoads.rows.find((r) => r.national_code === p1NationalCode);
    expect(p1Row).toMatchObject({
      obligated_target: 20, // yearly profile overrides 24h default
      assigned_obligated_hours: 30, // 12 + 12 + 6
      assigned_non_obligated_hours: 6,
      obligated_gap: 10, // 30 - 20
    });

    const p2Row = allLoads.rows.find((r) => r.national_code === p2NationalCode);
    expect(p2Row).toMatchObject({
      obligated_target: 24,
      assigned_obligated_hours: 0,
      obligated_gap: -24,
    });

    // HAVING obligated_gap < 0 filters under-allocated personnel only
    const underAllocated = await executeReport(
      partnerActor,
      {
        dataset: "personnel_load_balance",
        columns: [
          "personnel_id",
          "national_code",
          "obligated_target",
          "assigned_obligated_hours",
          "obligated_gap",
        ],
        filters: [
          { field: "academic_year_id", operator: "eq", value: currentYearId },
          {
            field: "personnel_id",
            operator: "in",
            value: [pPrincipalTeacherId, pIdleTeacherId],
          },
        ],
        having: [{ field: "obligated_gap", operator: "lt", value: 0 }],
      },
      "127.0.0.1"
    );
    expect(underAllocated.rows).toHaveLength(1);
    expect(underAllocated.rows[0].personnel_id).toBe(pIdleTeacherId);

    // Service-year rule: >= 20y teaching staff without overrides get 20h, while executive roles stay 24h.
    await db
      .update(personnel)
      .set({ defaultObligatedHours: null, serviceYears: 22 })
      .where(eq(personnel.id, pIdleTeacherId));
    await db
      .update(personnel)
      .set({ defaultObligatedHours: null, serviceYears: 25 })
      .where(eq(personnel.id, pPrincipalTeacherId));
    await db
      .update(personnelYearlyProfiles)
      .set({ deletedAt: new Date() })
      .where(eq(personnelYearlyProfiles.personnelId, pPrincipalTeacherId));
    try {
      const syLoads = await executeReport(
        partnerActor,
        {
          dataset: "personnel_load_balance",
          filters: [
            { field: "academic_year_id", operator: "eq", value: currentYearId },
            {
              field: "personnel_id",
              operator: "in",
              value: [pPrincipalTeacherId, pIdleTeacherId],
            },
          ],
        },
        "127.0.0.1"
      );
      const seniorTeacherRow = syLoads.rows.find(
        (r) => r.national_code === p2NationalCode
      );
      const seniorPrincipalRow = syLoads.rows.find(
        (r) => r.national_code === p1NationalCode
      );
      expect(seniorTeacherRow).toMatchObject({
        obligated_target: 20,
        obligated_gap: -20,
      });
      expect(seniorPrincipalRow).toMatchObject({
        obligated_target: 24,
        obligated_gap: 6,
      });
    } finally {
      await db
        .update(personnel)
        .set({ defaultObligatedHours: "24.00", serviceYears: null })
        .where(eq(personnel.id, pIdleTeacherId));
      await db
        .update(personnel)
        .set({ defaultObligatedHours: "24.00", serviceYears: null })
        .where(eq(personnel.id, pPrincipalTeacherId));
      await db
        .update(personnelYearlyProfiles)
        .set({ deletedAt: null })
        .where(eq(personnelYearlyProfiles.personnelId, pPrincipalTeacherId));
    }
  });

  it("enforces RBAC, logs report.execute/report.export, manages saved reports, and exports safe RTL xlsx", async () => {
    // partnerActor lacks org_units:view -> blocked on school_staffing_balance
    await expect(
      executeReport(
        partnerActor,
        { dataset: "school_staffing_balance" },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);

    // Authorization must run before spec validation so no dataset/column details leak.
    await expect(
      executeReport(
        partnerActor,
        { dataset: "school_staffing_balance", columns: ["not_allowed_column"] },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);

    await expect(
      saveReportTemplate(
        partnerActor,
        {
          title: "قالب غیرمجاز",
          datasetKey: "org_units",
          querySpec: { columns: ["not_allowed_column"] },
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);

    // Rejects malicious unregistered column
    await expect(
      executeReport(
        execActor,
        { dataset: "personnel", columns: ["1; DROP TABLE users--"] },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    // pageSize above the shared hard cap is rejected, not silently clamped.
    await expect(
      executeReport(
        execActor,
        { dataset: "personnel", pageSize: 501 },
        "127.0.0.1"
      )
    ).rejects.toThrow(ValidationError);

    // Saved report CRUD
    const template = await saveReportTemplate(
      execActor,
      {
        title: "گزارش کسری موظفی همکاران",
        datasetKey: "personnel_load_balance",
        querySpec: {
          dataset: "personnel_load_balance",
          having: [{ field: "obligated_gap", operator: "lt", value: 0 }],
        },
        isShared: true,
        sharedRoleKeys: ["hr_specialist", "partner_viewer"],
      },
      "127.0.0.1"
    );
    createdSavedReportIds.push(template.id);

    const visibleToPartner = await listSavedReports(partnerActor);
    expect(visibleToPartner.some((t) => t.id === template.id)).toBe(true);

    await expect(
      deleteSavedReport(execActor, "not-a-valid-uuid", "127.0.0.1")
    ).rejects.toThrow(ValidationError);

    await deleteSavedReport(execActor, template.id, "127.0.0.1");
    const afterDelete = await listSavedReports(partnerActor);
    expect(afterDelete.some((t) => t.id === template.id)).toBe(false);

    // Safe RTL Excel export + audit logs
    const exported = await exportReportToExcelBuffer(
      execActor,
      {
        dataset: "personnel",
        columns: ["national_code", "full_name", "primary_post_title", "default_obligated_hours"],
        filters: [{ field: "id", operator: "eq", value: pFormulaNameId }],
      },
      "127.0.0.1"
    );
    expect(exported.filename).toMatch(/^payesh-personnel-.*\.xlsx$/);
    expect(exported.rowCount).toBe(1);
    expect(exported.truncated).toBe(false);

    // Excel export exceeding the row cap reports truncation instead of dropping rows silently.
    const capped = await exportReportToExcelBuffer(
      execActor,
      {
        dataset: "personnel",
        columns: ["national_code", "full_name"],
        filters: [
          {
            field: "id",
            operator: "in",
            value: [pFormulaNameId, pIdleTeacherId],
          },
        ],
      },
      "127.0.0.1",
      { maxRows: 1 }
    );
    expect(capped.rowCount).toBe(1);
    expect(capped.truncated).toBe(true);
    const cappedWorkbook = new Workbook();
    await cappedWorkbook.xlsx.load(capped.buffer);
    expect(cappedWorkbook.worksheets[0].rowCount).toBe(2);

    const wb = new Workbook();
    await wb.xlsx.load(exported.buffer);
    const sheet = wb.worksheets[0];
    expect(sheet.views[0]?.rightToLeft).toBe(true);
    expect(sheet.getRow(1).font?.bold).toBe(true);
    // Formula injection payload neutralized with leading apostrophe, numeric hours preserved
    expect(sheet.getRow(2).getCell(3).value).toBe("'=CMD|' /C calc'!A0");
    expect(sheet.getRow(2).getCell(4).value).toBe(24);

    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.actorId, execActor.id))
      .orderBy(desc(auditLogs.createdAt));
    expect(logs.some((l) => l.action === "report.execute")).toBe(true);
    expect(logs.some((l) => l.action === "report.export")).toBe(true);
  });

  it("shows and exports edited catalog labels for enum columns while filtering on raw codes", async () => {
    const catalogAdmin: SessionUser = {
      ...hrEduActor,
      permissions: [...hrEduActor.permissions, "admin:manage_catalogs"],
    };
    const [schoolType] = await db
      .select()
      .from(catalogItems)
      .where(
        and(
          eq(catalogItems.category, "unit_type"),
          eq(catalogItems.code, "school")
        )
      );
    const [schoolStaff] = await db
      .select()
      .from(catalogItems)
      .where(
        and(
          eq(catalogItems.category, "staff_category"),
          eq(catalogItems.code, "school_staff")
        )
      );
    expect(schoolType).toBeDefined();
    expect(schoolStaff).toBeDefined();

    try {
      await updateCatalogItem(catalogAdmin, schoolType.id, {
        label: "مدرسه ویژه گزارش",
      });
      await updateCatalogItem(catalogAdmin, schoolStaff.id, {
        label: "همکاران آموزشی گزارش",
      });
      await db
        .update(personnel)
        .set({ staffCategory: "school_staff" })
        .where(eq(personnel.id, pPrincipalTeacherId));

      const units = await executeReport(
        execActor,
        {
          dataset: "org_units",
          columns: ["unit_code", "unit_type"],
          filters: [
            {
              field: "unit_code",
              operator: "contains",
              value: `REP-A-${unique}`,
            },
            { field: "unit_type", operator: "eq", value: "school" },
          ],
        },
        "127.0.0.1"
      );
      expect(units.rows).toHaveLength(1);
      expect(units.rows[0].unit_type).toBe("مدرسه ویژه گزارش");

      const staff = await executeReport(
        execActor,
        {
          dataset: "personnel",
          columns: ["id", "staff_category"],
          filters: [
            { field: "id", operator: "eq", value: pPrincipalTeacherId },
          ],
        },
        "127.0.0.1"
      );
      expect(staff.rows).toHaveLength(1);
      expect(staff.rows[0].staff_category).toBe("همکاران آموزشی گزارش");

      const exported = await exportReportToExcelBuffer(
        execActor,
        {
          dataset: "org_units",
          columns: ["unit_code", "unit_type"],
          filters: [
            {
              field: "unit_code",
              operator: "contains",
              value: `REP-A-${unique}`,
            },
          ],
        },
        "127.0.0.1"
      );
      const wb = new Workbook();
      await wb.xlsx.load(exported.buffer);
      const sheet = wb.worksheets[0];
      expect(sheet.getRow(1).getCell(2).value).toBe("نوع واحد");
      expect(sheet.getRow(2).getCell(2).value).toBe("مدرسه ویژه گزارش");
    } finally {
      await updateCatalogItem(catalogAdmin, schoolType.id, {
        label: schoolType.label,
      });
      await updateCatalogItem(catalogAdmin, schoolStaff.id, {
        label: schoolStaff.label,
      });
      await db
        .update(personnel)
        .set({ staffCategory: "school_staff" })
        .where(eq(personnel.id, pPrincipalTeacherId));
    }
  });
});
