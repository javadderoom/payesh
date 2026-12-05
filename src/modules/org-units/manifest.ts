import type { ModuleManifest } from "@/registry/module-registry";

export const orgUnitsManifest: ModuleManifest = {
  key: "org-units",
  title: "واحدهای سازمانی و مدارس",
  basePath: "/org-units",
  navOrder: 10,
  permissions: ["org_units:view", "org_units:edit"],
  datasets: ["org_units", "school_staffing_balance"],
};
