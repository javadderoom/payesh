import type { ModuleManifest } from "@/registry/module-registry";

export const adminManifest: ModuleManifest = {
  key: "admin",
  title: "مدیریت سامانه و دسترسی‌ها",
  basePath: "/admin/users",
  navOrder: 100,
  permissions: [
    "admin:manage_users_roles",
    "admin:manage_catalogs",
    "admin:view_audit_logs",
  ],
  datasets: [],
};
