import { hasPermission } from "@/core/rbac/permissions";
import {
  listAcademicYears,
  listCatalogOptionsByCategories,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { getStaffingWorkbenchData } from "@/modules/staffing/service";
import { requirePageUser } from "../access";
import { StaffingWorkbench } from "./staffing-workbench";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function StaffingPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("org_units:view");
  await requirePageUser("personnel:view");

  const params = await searchParams;
  const yearParam = first(params.year).trim() || undefined;
  const rawTab = first(params.tab);
  const initialTab =
    rawTab === "candidates" || rawTab === "drafts" || rawTab === "analysis"
      ? rawTab
      : "slots";

  const [data, years, disciplines, catalogOptions] = await Promise.all([
    getStaffingWorkbenchData(user, { academicYearId: yearParam }),
    listAcademicYears(user),
    listTeachingDisciplines(user),
    listCatalogOptionsByCategories(user, [
      "education_level",
      "gender_type",
      "reduction_reason",
    ]),
  ]);

  const canEdit = hasPermission(user, "personnel:edit");
  const canExport = hasPermission(user, "reports:export");

  return (
    <StaffingWorkbench
      data={data}
      years={years}
      educationLevels={catalogOptions.education_level}
      genderTypes={catalogOptions.gender_type}
      disciplines={disciplines.map((d) => ({ id: d.id, name: d.name }))}
      reductionReasons={catalogOptions.reduction_reason}
      canEdit={canEdit}
      canExport={canExport}
      initialTab={initialTab}
    />
  );
}
