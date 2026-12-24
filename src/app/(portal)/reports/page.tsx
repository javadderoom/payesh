import { hasPermission } from "@/core/rbac/permissions";
import { getPermittedDatasets } from "@/modules/reporting/datasets";
import { listSavedReports } from "@/modules/reporting/saved-reports";
import { requirePageUser } from "../access";
import { ReportsWorkspace } from "./reports-workspace";

export default async function ReportsPage() {
  const user = await requirePageUser("reports:view");
  const datasets = getPermittedDatasets(user);
  const saved = await listSavedReports(user);
  const canExport = hasPermission(user, "reports:export");

  return (
    <main className="space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">گزارش‌ها و خروجی اکسل</h1>
        <p className="text-xs text-slate-500">
          ساخت گزارش پویا، فیلتر و انتخاب ستون، ذخیره قالب و خروجی Excel راست‌به‌چپ
        </p>
      </header>

      <ReportsWorkspace
        datasets={datasets}
        savedReports={saved.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          datasetKey: item.datasetKey,
          querySpec: item.querySpec as Record<string, unknown>,
          isShared: item.isShared,
          isOwner: item.ownerId === user.id || hasPermission(user, "admin:manage_users_roles"),
        }))}
        canExport={canExport}
      />
    </main>
  );
}
