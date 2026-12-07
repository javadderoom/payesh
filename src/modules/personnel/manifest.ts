import type { ModuleManifest } from "@/registry/module-registry";

export const personnelManifest: ModuleManifest = {
  key: "personnel",
  title: "پرسنل و ابلاغ‌ها",
  basePath: "/personnel",
  navOrder: 20,
  permissions: ["personnel:view", "personnel:edit"],
  datasets: ["personnel", "assignments", "personnel_load_balance"],
};
