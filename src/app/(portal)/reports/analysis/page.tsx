import { hasPermission } from "@/core/rbac/permissions";
import { listAcademicYears } from "@/modules/catalogs/service";
import { listHrIndexes } from "@/modules/hr-indexes/service";
import { getStaffingWorkbenchData } from "@/modules/staffing/service";
import { requirePageUser } from "../../access";
import { StaffingAnalysisView } from "./staffing-analysis-view";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function ReportsAnalysisPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("reports:view");
  await requirePageUser("org_units:view");
  await requirePageUser("personnel:view");

  const params = await searchParams;
  const yearParam = first(params.year).trim() || undefined;

  const [data, years, indexesData] = await Promise.all([
    getStaffingWorkbenchData(user, { academicYearId: yearParam }),
    listAcademicYears(user),
    listHrIndexes(user, { academicYearId: yearParam }),
  ]);

  return (
    <StaffingAnalysisView
      academicYear={data.academicYear}
      years={years}
      openSlots={data.openSlots}
      surplusSlots={data.surplusSlots}
      candidates={data.candidates}
      hrIndexesSummary={indexesData.summary}
      hrIndexRows={indexesData.rows}
      canExport={hasPermission(user, "reports:export")}
    />
  );
}
