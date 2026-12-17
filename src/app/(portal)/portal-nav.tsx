import {
  Building2,
  FileSpreadsheet,
  FolderCog,
  LayoutDashboard,
  ScrollText,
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
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/org-units",
    label: "واحدهای سازمانی",
    shortLabel: "واحدها",
    permission: "org_units:view",
    icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/personnel",
    label: "پرسنل",
    shortLabel: "پرسنل",
    permission: "personnel:view",
    icon: <Users className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/reports",
    label: "گزارش‌ها",
    shortLabel: "گزارش‌ها",
    permission: "reports:view",
    icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/users",
    label: "کاربران و نقش‌ها",
    shortLabel: "کاربران",
    permission: "admin:manage_users_roles",
    icon: <UserCog className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/catalogs",
    label: "کاتالوگ‌ها",
    shortLabel: "کاتالوگ‌ها",
    permission: "admin:manage_catalogs",
    icon: <FolderCog className="h-4 w-4" aria-hidden="true" />,
  },
  {
    href: "/admin/audit-logs",
    label: "لاگ ممیزی",
    shortLabel: "لاگ ممیزی",
    permission: "admin:view_audit_logs",
    icon: <ScrollText className="h-4 w-4" aria-hidden="true" />,
  },
];

/** Keep only the entries the user's permissions allow. */
export function visiblePortalNav(
  permissions: readonly string[]
): AppNavItem[] {
  return PORTAL_NAV_ITEMS.filter(
    (item) => !item.permission || permissions.includes(item.permission)
  );
}
