import {
  ArrowLeftRight,
  Building2,
  FileSpreadsheet,
  FolderCog,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  Users,
  UserCog,
} from "lucide-react";
import type { AppNavItem } from "@/components/layout/app-shell";

/** Sidebar entries of the signed-in portal; each guarded by its module permission. */
export const PORTAL_NAV_ITEMS: readonly AppNavItem[] = [
  {
    href: "/",
    label: "داشبورد",
    shortLabel: "خانه",
    group: "عمومی",
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/org-units",
    label: "واحدهای سازمانی",
    shortLabel: "واحدها",
    group: "سازمان و پرسنل",
    permission: "org_units:view",
    icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/personnel",
    label: "پرسنل",
    shortLabel: "پرسنل",
    group: "سازمان و پرسنل",
    permission: "personnel:view",
    icon: <Users className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/staffing",
    label: "جایابی و ابلاغ",
    shortLabel: "جایابی",
    group: "سازمان و پرسنل",
    permissions: ["org_units:view", "personnel:view"],
    icon: <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/reports",
    label: "گزارش‌ها",
    shortLabel: "گزارش‌ها",
    group: "گزارش‌ها",
    permission: "reports:view",
    icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/users",
    label: "کاربران",
    shortLabel: "کاربران",
    group: "مدیریت",
    permission: "admin:manage_users_roles",
    icon: <UserCog className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/roles",
    label: "نقش‌ها و دسترسی‌ها",
    shortLabel: "نقش‌ها",
    group: "مدیریت",
    permission: "admin:manage_users_roles",
    icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/catalogs",
    label: "کاتالوگ‌ها",
    shortLabel: "کاتالوگ‌ها",
    group: "مدیریت",
    permission: "admin:manage_catalogs",
    icon: <FolderCog className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/audit-logs",
    label: "لاگ ممیزی",
    shortLabel: "لاگ ممیزی",
    group: "مدیریت",
    permission: "admin:view_audit_logs",
    icon: <ScrollText className="h-4 w-4" aria-hidden="true" />,
  },
];

/** Keep only the entries the user's permissions allow. */
export function visiblePortalNav(
  permissions: readonly string[]
): AppNavItem[] {
  return PORTAL_NAV_ITEMS.filter((item) => {
    if (item.permission && !permissions.includes(item.permission)) {
      return false;
    }
    if (
      item.permissions &&
      !item.permissions.every((perm) => permissions.includes(perm))
    ) {
      return false;
    }
    return true;
  });
}
