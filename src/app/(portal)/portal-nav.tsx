import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileSpreadsheet,
  FolderCog,
  Gauge,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListChecks,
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
    children: [
      {
        href: "/staffing",
        label: "جای‌های خالی",
        permissions: ["org_units:view", "personnel:view"],
        icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/staffing/candidates",
        label: "نیروهای آزاد و استخر",
        permissions: ["org_units:view", "personnel:view"],
        icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/staffing/drafts",
        label: "پیش‌نویس‌ها",
        permissions: ["org_units:view", "personnel:view"],
        icon: <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
  },
  {
    href: "/reports",
    label: "گزارش‌ها",
    shortLabel: "گزارش‌ها",
    group: "گزارش‌ها",
    permission: "reports:view",
    icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
    children: [
      {
        href: "/reports",
        label: "گزارش‌ساز سفارشی",
        permission: "reports:view",
        icon: <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/reports/analysis",
        label: "تحلیل کمبود و مازاد",
        permissions: ["reports:view", "org_units:view", "personnel:view"],
        icon: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/reports/indexes",
        label: "شاخص‌های نیروی انسانی",
        permissions: ["reports:view", "org_units:view"],
        icon: <Gauge className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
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
    href: "/admin/catalogs/years",
    label: "کاتالوگ‌ها",
    shortLabel: "کاتالوگ‌ها",
    group: "مدیریت",
    permission: "admin:manage_catalogs",
    icon: <FolderCog className="h-4 w-4" aria-hidden="true" />,
    children: [
      {
        href: "/admin/catalogs/years",
        label: "سال‌های تحصیلی",
        permission: "admin:manage_catalogs",
        icon: <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/admin/catalogs/positions",
        label: "سمت‌ها",
        permission: "admin:manage_catalogs",
        icon: <FolderCog className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/admin/catalogs/disciplines",
        label: "رشته‌های تدریس",
        permission: "admin:manage_catalogs",
        icon: <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        href: "/admin/catalogs/lookups",
        label: "مقادیر پایه",
        permission: "admin:manage_catalogs",
        icon: <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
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

function isAllowed(item: AppNavItem, permissions: readonly string[]): boolean {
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
}

/** Keep only the entries (and nested children) the user's permissions allow. */
export function visiblePortalNav(
  permissions: readonly string[]
): AppNavItem[] {
  return PORTAL_NAV_ITEMS.filter((item) => isAllowed(item, permissions))
    .map((item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((child) =>
              isAllowed(child, permissions)
            ),
          }
        : item
    )
    .filter((item) => !item.children || item.children.length > 0);
}
