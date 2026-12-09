import { desc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginWithPassword } from "@/core/auth/auth-service";
import { hashPassword } from "@/core/auth/password";
import {
  createSession,
  validateAndTouchSession,
} from "@/core/auth/session";
import type { SessionUser } from "@/core/auth/types";
import { logAuditEvent, queryAuditLogs } from "@/core/audit/audit-service";
import { withAudit } from "@/core/audit/with-audit";
import { db, pool } from "@/core/db";
import {
  academicYears,
  auditLogs,
  positionCatalog,
  roles,
  teachingDisciplines,
  userRoles,
  users,
} from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  ConflictError,
  ForbiddenError,
  hasPermission,
  requirePermission,
  UnauthorizedError,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  createUserByAdmin,
  deactivateUser,
  listRoles,
  listUsers,
  resetUserPasswordByAdmin,
  saveRole,
  updateUserRoles,
} from "@/modules/admin/service";
import {
  createAcademicYear,
  createPosition,
  createTeachingDiscipline,
  listPositions,
  resolveDisciplineByNameOrAlias,
  setCurrentAcademicYear,
  updatePosition,
} from "@/modules/catalogs/service";

describe("RBAC, append-only audit log, catalogs, and admin service", () => {
  const createdUserIds: string[] = [];
  const createdRoleKeys: string[] = [];
  const createdYearCodes: string[] = [];
  const createdDisciplineCodes: string[] = [];
  const createdPositionCodes: string[] = [];

  const superAdminActor: SessionUser = {
    id: "00000000-0000-0000-0000-000000000001",
    username: "test_super_admin",
    nationalCode: "0010350829",
    mobile: "09120000001",
    fullName: "مدیر سامانه آزمایشی",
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
      "admin:manage_catalogs",
      "admin:view_audit_logs",
    ],
  };

  const partnerViewerActor: SessionUser = {
    id: "00000000-0000-0000-0000-000000000002",
    username: "test_finance_viewer",
    nationalCode: "0077654321",
    mobile: "09120000002",
    fullName: "کارشناس مالی آزمایشی",
    mustChangePassword: false,
    roleKeys: ["partner_viewer"],
    permissions: ["personnel:view", "reports:view"],
  };

  let realAdminId: string;

  beforeAll(async () => {
    await seedDefaultRolesAndCatalogs();

    const unique = Math.floor(100000 + Math.random() * 900000);
    const [adminRow] = await db
      .insert(users)
      .values({
        username: `task4_admin_${unique}`,
        nationalCode: `98${unique}11`,
        mobile: `09121${unique}`,
        fullName: "مدیر تست تسک ۴",
        passwordHash: await hashPassword("AdminTest!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    realAdminId = adminRow.id;
    createdUserIds.push(adminRow.id);
    superAdminActor.id = realAdminId;

    const [superAdminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.key, "super_admin"));
    await db
      .insert(userRoles)
      .values({ userId: realAdminId, roleId: superAdminRole.id });
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    if (createdRoleKeys.length > 0) {
      await db.delete(roles).where(inArray(roles.key, createdRoleKeys));
    }
    if (createdYearCodes.length > 0) {
      await db
        .delete(academicYears)
        .where(inArray(academicYears.code, createdYearCodes));
      await db
        .update(academicYears)
        .set({ isCurrent: true })
        .where(eq(academicYears.code, "1405-1406"));
    }
    if (createdDisciplineCodes.length > 0) {
      await db
        .delete(teachingDisciplines)
        .where(inArray(teachingDisciplines.code, createdDisciplineCodes));
    }
    if (createdPositionCodes.length > 0) {
      await db
        .delete(positionCatalog)
        .where(inArray(positionCatalog.code, createdPositionCodes));
    }
    await pool.end();
  });

  it("enforces module permissions strictly via hasPermission and requirePermission", () => {
    expect(() => requirePermission(null, "personnel:view")).toThrow(
      UnauthorizedError
    );

    expect(hasPermission(partnerViewerActor, "personnel:view")).toBe(true);
    expect(hasPermission(partnerViewerActor, "personnel:edit")).toBe(false);

    expect(() =>
      requirePermission(partnerViewerActor, "personnel:view")
    ).not.toThrow();
    expect(() =>
      requirePermission(partnerViewerActor, "personnel:edit")
    ).toThrow(ForbiddenError);
    expect(() =>
      requirePermission(partnerViewerActor, "admin:view_audit_logs")
    ).toThrow(ForbiddenError);
  });

  it("logs both write and sensitive read/usage events and gates audit query by permission", async () => {
    await logAuditEvent({
      actorId: realAdminId,
      action: "personnel.view",
      module: "personnel",
      entityId: "person-123",
      metadata: { reason: "detail_page" },
      ipAddress: "127.0.0.1",
    });
    await logAuditEvent({
      actorId: realAdminId,
      action: "report.execute",
      module: "reporting",
      metadata: { dataset: "school_staffing_balance" },
      ipAddress: "127.0.0.1",
    });
    await logAuditEvent({
      actorId: realAdminId,
      action: "report.export",
      module: "reporting",
      metadata: { format: "xlsx" },
      ipAddress: "127.0.0.1",
    });

    await expect(
      queryAuditLogs(partnerViewerActor, { module: "personnel" })
    ).rejects.toThrow(ForbiddenError);

    const logs = await queryAuditLogs(superAdminActor, {
      actorId: realAdminId,
      module: "reporting",
      page: 1,
      pageSize: 10,
    });
    expect(logs.items.some((l) => l.action === "report.execute")).toBe(true);
    expect(logs.items.some((l) => l.action === "report.export")).toBe(true);
  });

  it("commits the mutation and its audit row in one transaction", async () => {
    const roleKey = `with_audit_${Date.now()}`;
    const action = `test.with_audit.${Date.now()}`;
    createdRoleKeys.push(roleKey);

    const created = await withAudit(
      async (tx) => {
        const [row] = await tx
          .insert(roles)
          .values({ key: roleKey, title: "نقش تست ممیزی", permissions: [] })
          .returning();
        return row;
      },
      (row) => ({
        actorId: realAdminId,
        action,
        module: "test",
        entityId: row.id,
      })
    );

    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, action));
    expect(logs).toHaveLength(1);
    expect(logs[0].entityId).toBe(created.id);

    // A failing audit callback must roll the mutation back.
    const failingKey = `with_audit_fail_${Date.now()}`;
    await expect(
      withAudit(
        async (tx) => {
          await tx.insert(roles).values({
            key: failingKey,
            title: "نقش ناموفق",
            permissions: [],
          });
        },
        () => {
          throw new ConflictError("audit failure");
        }
      )
    ).rejects.toThrow(ConflictError);

    const leftover = await db
      .select()
      .from(roles)
      .where(eq(roles.key, failingKey));
    expect(leftover).toHaveLength(0);
  });

  it("records login_success and login_failed events in audit_logs", async () => {
    const [adminRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, realAdminId));

    await loginWithPassword({
      identifier: adminRow.username,
      password: "WrongPassword!2026",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });
    await loginWithPassword({
      identifier: adminRow.username,
      password: "AdminTest!2026",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    const recent = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.actorId, realAdminId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(10);

    expect(recent.some((e) => e.action === "auth.login_failed")).toBe(true);
    expect(recent.some((e) => e.action === "auth.login_success")).toBe(true);
  });

  it("manages academic years, discipline alias resolution, and dynamic position obligated hours", async () => {
    const yearCode = `1406-1407`;
    createdYearCodes.push(yearCode);

    const year = await createAcademicYear(
      superAdminActor,
      { code: yearCode, title: "سال تحصیلی ۱۴۰۶-۱۴۰۷" },
      "127.0.0.1"
    );
    await setCurrentAcademicYear(superAdminActor, year.id, "127.0.0.1");

    const discCode = `DISC_AR_${Date.now()}`;
    createdDisciplineCodes.push(discCode);
    await createTeachingDiscipline(
      superAdminActor,
      {
        code: discCode,
        name: "عربی",
        aliases: ["زبان عربی", "دبیری عربی"],
      },
      "127.0.0.1"
    );

    const resolved = await resolveDisciplineByNameOrAlias("زبان عربي");
    expect(resolved?.name).toBe("عربی");

    // Dynamic position catalog (e.g., vice principal 36h -> 30h)
    const posCode = `pos_test_${Date.now()}`;
    createdPositionCodes.push(posCode);
    const pos = await createPosition(
      superAdminActor,
      {
        code: posCode,
        title: "معاون پرورشی آزمایشی",
        roleType: "vice_principal",
        defaultObligatedHours: 36,
        requiresDiscipline: false,
      },
      "127.0.0.1"
    );
    expect(pos.defaultObligatedHours).toBe("36.00");

    const updatedPos = await updatePosition(
      superAdminActor,
      pos.id,
      { defaultObligatedHours: 30 },
      "127.0.0.1"
    );
    expect(updatedPos.defaultObligatedHours).toBe("30.00");

    const allPos = await listPositions(partnerViewerActor);
    expect(allPos.some((p) => p.code === posCode)).toBe(true);

    await expect(
      createPosition(
        partnerViewerActor,
        {
          code: `${posCode}_2`,
          title: "غیرمجاز",
          roleType: "other",
          defaultObligatedHours: 24,
          requiresDiscipline: false,
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it("creates users, updates roles, deactivates with immediate session revocation, and manages roles", async () => {
    const allRoles = await listRoles(superAdminActor);
    const partnerRole = allRoles.find((r) => r.key === "partner_viewer")!;
    const hrRole = allRoles.find((r) => r.key === "hr_specialist")!;

    const unique = Math.floor(100000 + Math.random() * 900000);
    const created = await createUserByAdmin(
      superAdminActor,
      {
        username: `staff_${unique}`,
        nationalCode: "0010350829",
        mobile: "۰۹۱۲۳۴۵۶۷۸۹",
        fullName: "زهرا احمدی",
        temporaryPassword: "TempUser!2026",
        roleIds: [partnerRole.id],
      },
      "127.0.0.1"
    );
    createdUserIds.push(created.id);

    expect(created.mustChangePassword).toBe(true);
    expect(created.mobile).toBe("09123456789");
    expect(
      (created as unknown as Record<string, unknown>).passwordHash
    ).toBeUndefined();

    const usersList = await listUsers(superAdminActor);
    const listed = usersList.find((u) => u.id === created.id);
    expect(listed?.roleKeys).toEqual(["partner_viewer"]);
    expect(
      (listed as unknown as Record<string, unknown>).passwordHash
    ).toBeUndefined();

    await updateUserRoles(
      superAdminActor,
      created.id,
      [hrRole.id],
      "127.0.0.1"
    );

    const session = await createSession(created.id, "127.0.0.1", "vitest");
    expect((await validateAndTouchSession(session.token))?.roleKeys).toEqual([
      "hr_specialist",
    ]);

    // Deactivating revokes sessions immediately
    await deactivateUser(superAdminActor, created.id, "127.0.0.1");
    expect(await validateAndTouchSession(session.token)).toBeNull();

    // Admin password reset forces mustChangePassword & revokes active sessions
    const customRoleKey = `custom_role_${unique}`;
    createdRoleKeys.push(customRoleKey);
    const customRole = await saveRole(
      superAdminActor,
      {
        key: customRoleKey,
        title: "نقش سفارشی",
        permissions: ["org_units:view", "reports:view"],
      },
      "127.0.0.1"
    );
    expect(customRole.permissions).toEqual(["org_units:view", "reports:view"]);

    await resetUserPasswordByAdmin(
      superAdminActor,
      created.id,
      "ResetAdmin!2026",
      "127.0.0.1"
    );
    const [reloaded] = await db
      .select()
      .from(users)
      .where(eq(users.id, created.id));
    expect(reloaded.mustChangePassword).toBe(true);

    // Creating a second active user with the same mobile must fail with ConflictError
    await expect(
      createUserByAdmin(
        superAdminActor,
        {
          username: `dup_mob_${unique}`,
          nationalCode: "0010350837",
          mobile: "09123456789",
          fullName: "کاربر تکراری",
          temporaryPassword: "TempUser!2026",
          roleIds: [partnerRole.id],
        },
        "127.0.0.1"
      )
    ).rejects.toThrow(ConflictError);
  });

  it("refuses to strip the last administrator permission", async () => {
    const [partnerRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.key, "partner_viewer"));
    await expect(
      updateUserRoles(superAdminActor, realAdminId, [partnerRole.id], "127.0.0.1")
    ).rejects.toThrow(ValidationError);
  });
});
