import { hasPermission } from "@/core/rbac/permissions";
import {
  listCatalogOptionsByCategories,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { requirePageUser } from "../../access";
import { PersonnelForm } from "../personnel-form";

const PERSONNEL_CATALOG_CATEGORIES = [
  "staff_category",
  "person_gender",
  "employment_status",
  "employment_type",
  "degree",
  "current_status",
  "employment_state",
  "payroll_status",
  "occupational_category",
  "job_family",
  "post_title",
] as const;

export default async function NewPersonnelPage() {
  const user = await requirePageUser("personnel:edit");

  const [positions, disciplines, catalogOptions] = await Promise.all([
    listPositions(user),
    listTeachingDisciplines(user),
    listCatalogOptionsByCategories(user, PERSONNEL_CATALOG_CATEGORIES),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">ثبت پرسنل جدید</h1>
        <p className="text-xs text-slate-500">
          مشخصات کافی برای ساخت پرونده را وارد کنید؛ بقیه را بعداً از صفحه
          پرونده تکمیل می‌کنید.
        </p>
      </header>

      <PersonnelForm
        mode="create"
        positions={positions.map((position) => ({
          id: position.id,
          title: position.title,
        }))}
        disciplines={disciplines.map((discipline) => ({
          id: discipline.id,
          name: discipline.name,
        }))}
        catalogOptions={catalogOptions}
        canManageCatalogs={hasPermission(user, "admin:manage_catalogs")}
      />
    </main>
  );
}
