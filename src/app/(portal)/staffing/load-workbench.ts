import { hasPermission } from "@/core/rbac/permissions";
import {
  listAcademicYears,
  listCatalogOptionsByCategories,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { listHrIndexes } from "@/modules/hr-indexes/service";
import { getStaffingWorkbenchData } from "@/modules/staffing/service";
import { requirePageUser } from "../access";

export type StaffingSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Shared server loader for `/staffing`, `/staffing/candidates`, and `/staffing/drafts`. */
export async function loadStaffingPageData(params: StaffingSearchParams) {
  const user = await requirePageUser("org_units:view");
  await requirePageUser("personnel:view");

  const yearParam = firstParam(params.year).trim() || undefined;
  const canViewReports = hasPermission(user, "reports:view");
  const [data, years, disciplines, catalogOptions, hrIndexesData] =
    await Promise.all([
      getStaffingWorkbenchData(user, { academicYearId: yearParam }),
      listAcademicYears(user),
      listTeachingDisciplines(user),
      listCatalogOptionsByCategories(user, [
        "education_level",
        "gender_type",
        "reduction_reason",
      ]),
      canViewReports
        ? listHrIndexes(user, { academicYearId: yearParam })
        : Promise.resolve({ academicYear: null, rows: [], summary: null }),
    ]);

  return {
    data,
    years,
    educationLevels: catalogOptions.education_level,
    genderTypes: catalogOptions.gender_type,
    disciplines: disciplines.map((d) => ({ id: d.id, name: d.name })),
    reductionReasons: catalogOptions.reduction_reason,
    hrIndexRows: hrIndexesData.rows,
    canEdit: hasPermission(user, "personnel:edit"),
    canExport: hasPermission(user, "reports:export"),
  };
}
