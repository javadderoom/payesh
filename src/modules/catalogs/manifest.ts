import type { ModuleManifest } from "@/registry/module-registry";

export const catalogsManifest: ModuleManifest = {
  key: "catalogs",
  title: "اطلاعات پایه و کاتالوگ‌ها",
  basePath: "/admin/catalogs",
  navOrder: 90,
  permissions: ["admin:manage_catalogs"],
  datasets: [],
};
