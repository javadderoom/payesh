import {
  listAcademicYears,
  listCatalogItems,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { requirePageUser } from "../../access";
import { CatalogsWorkspace } from "./catalogs-workspace";

export default async function AdminCatalogsPage() {
  const user = await requirePageUser("admin:manage_catalogs");

  const [years, positions, disciplines, items] = await Promise.all([
    listAcademicYears(user),
    listPositions(user, true),
    listTeachingDisciplines(user, true),
    listCatalogItems(user, { includeInactive: true }),
  ]);

  return (
    <main className="space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">مدیریت کاتالوگ‌ها</h1>
        <p className="text-xs text-slate-500">
          سال تحصیلی، سمت‌ها، رشته‌های تدریس و همه مقادیر پایه فرم‌ها به‌صورت پویا
          و قابل ویرایش
        </p>
      </header>

      <CatalogsWorkspace
        years={years.map((y) => ({
          id: y.id,
          code: y.code,
          title: y.title,
          isCurrent: y.isCurrent,
        }))}
        positions={positions.map((p) => ({
          id: p.id,
          code: p.code,
          title: p.title,
          roleType: p.roleType,
          defaultObligatedHours: p.defaultObligatedHours,
          requiresDiscipline: p.requiresDiscipline,
          isActive: p.isActive,
        }))}
        disciplines={disciplines.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          aliases: d.aliases ?? [],
          isActive: d.isActive,
        }))}
        items={items.map((item) => ({
          id: item.id,
          category: item.category,
          code: item.code,
          label: item.label,
          sortOrder: item.sortOrder,
          isActive: item.isActive,
          isSystem: item.isSystem,
        }))}
      />
    </main>
  );
}
