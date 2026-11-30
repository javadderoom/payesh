import { db } from "./index";
import { academicYears, roles } from "./schema";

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

/** Seed the 5 default roles and initial academic year 1405-1406 idempotently. */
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

  await db
    .insert(academicYears)
    .values({
      code: "1405-1406",
      title: "سال تحصیلی ۱۴۰۵-۱۴۰۶",
      isCurrent: true,
    })
    .onConflictDoNothing({ target: academicYears.code });
}
