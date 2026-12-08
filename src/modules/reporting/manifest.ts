import type { ModuleManifest } from "@/registry/module-registry";

export const reportingManifest: ModuleManifest = {
  key: "reporting",
  title: "گزارش‌ساز و تراز نیروی انسانی",
  basePath: "/reports",
  navOrder: 30,
  permissions: ["reports:view", "reports:export"],
  datasets: [],
};
