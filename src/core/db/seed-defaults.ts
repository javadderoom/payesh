import { eq, sql } from "drizzle-orm";
import { db } from "./index";
import { academicYears, catalogItems, positionCatalog, roles } from "./schema";
import { DEFAULT_CATALOG_ITEMS } from "@/modules/catalogs/categories";

export const DEFAULT_ROLES = [
  {
    key: "super_admin",
    title: "مدیر سامانه",
    description: "دسترسی کامل به تمامی ماژول‌ها، مدیریت کاربران، نقش‌ها و لاگ ممیزی",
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
    isSystem: true,
  },
  {
    key: "executive",
    title: "مدیریت منطقه",
    description: "مشاهده و گزارش‌گیری جامع در سطح کل منطقه (فقط خواندنی)",
    permissions: [
      "org_units:view",
      "personnel:view",
      "reports:view",
      "reports:export",
    ],
    isSystem: true,
  },
  {
    key: "hr_specialist",
    title: "کارشناس نیروی انسانی",
    description: "مدیریت پرسنل، صلاحیت‌ها، موظفی و ابلاغ‌ها به‌همراه مشاهده مدارس و گزارش‌گیری",
    permissions: [
      "org_units:view",
      "personnel:view",
      "personnel:edit",
      "reports:view",
      "reports:export",
    ],
    isSystem: true,
  },
  {
    key: "education_specialist",
    title: "کارشناس آموزش و مدارس",
    description: "مدیریت مدارس، واحدهای سازمانی و نیاز ساعتی به‌همراه مشاهده پرسنل و گزارش‌گیری",
    permissions: [
      "org_units:view",
      "org_units:edit",
      "personnel:view",
      "reports:view",
      "reports:export",
    ],
    isSystem: true,
  },
  {
    key: "partner_viewer",
    title: "کارشناس واحد همکار",
    description: "دسترسی خواندنی و گزارش‌گیری روی پرسنل و ابلاغ‌ها (مانند واحد امور مالی)",
    permissions: ["personnel:view", "reports:view"],
    isSystem: true,
  },
] as const;

export const DEFAULT_POSITIONS = [
  {
    code: "teacher",
    title: "آموزگار / دبیر",
    roleType: "teacher" as const,
    defaultObligatedHours: "24.00",
    requiresDiscipline: true,
  },
  {
    code: "principal",
    title: "مدیر مدرسه",
    roleType: "principal" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
  {
    code: "vice_principal_edu",
    title: "معاون آموزشی مدرسه",
    roleType: "vice_principal" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
  {
    code: "vice_principal_exec",
    title: "معاون اجرایی مدرسه",
    roleType: "vice_principal" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
  {
    code: "vice_principal_parvareshi",
    title: "معاون پرورشی مدرسه",
    roleType: "vice_principal" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
  {
    code: "parvareshi_trainer",
    title: "مربی پرورشی",
    roleType: "parvareshi_trainer" as const,
    defaultObligatedHours: "24.00",
    requiresDiscipline: false,
  },
  {
    code: "counselor",
    title: "مشاور",
    roleType: "counselor" as const,
    defaultObligatedHours: "24.00",
    requiresDiscipline: false,
  },
  {
    code: "janitor",
    title: "خدمتگزار / سرایدار",
    roleType: "other" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
  {
    code: "admin_staff",
    title: "کارمند اداری",
    roleType: "admin_staff" as const,
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  },
] as const;

/** Seed default roles, academic year 1405-1406, and editable base positions idempotently. */
export async function seedDefaultRolesAndCatalogs(): Promise<void> {
  for (const role of DEFAULT_ROLES) {
    await db
      .insert(roles)
      .values({
        key: role.key,
        title: role.title,
        description: role.description,
        permissions: [...role.permissions],
        isSystem: role.isSystem,
      })
      .onConflictDoNothing({ target: roles.key });
  }

  for (const pos of DEFAULT_POSITIONS) {
    await db
      .insert(positionCatalog)
      .values({
        code: pos.code,
        title: pos.title,
        roleType: pos.roleType,
        defaultObligatedHours: pos.defaultObligatedHours,
        requiresDiscipline: pos.requiresDiscipline,
      })
      .onConflictDoNothing({ target: positionCatalog.code });
  }

  for (const item of DEFAULT_CATALOG_ITEMS) {
    await db
      .insert(catalogItems)
      .values({
        category: item.category,
        code: item.code,
        label: item.label,
        sortOrder: item.sortOrder,
        isSystem: item.isSystem ?? false,
        isActive: true,
      })
      .onConflictDoNothing({ target: [catalogItems.category, catalogItems.code] });
  }

  // Serialize seeding across concurrent test files/instances: a second
  // "current" academic year violates the partial unique index.
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('payesh:seed:academic_year'))`
    );
    const [currentYear] = await tx
      .select({ id: academicYears.id, code: academicYears.code })
      .from(academicYears)
      .where(eq(academicYears.isCurrent, true))
      .limit(1);
    const shouldBeCurrent = !currentYear || currentYear.code === "1405-1406";

    await tx
      .insert(academicYears)
      .values({
        code: "1405-1406",
        title: "سال تحصیلی ۱۴۰۵-۱۴۰۶",
        isCurrent: shouldBeCurrent,
      })
      .onConflictDoUpdate({
        target: academicYears.code,
        set: {
          title: "سال تحصیلی ۱۴۰۵-۱۴۰۶",
          isCurrent: shouldBeCurrent,
        },
      });
  });
}
