import { hasPermission } from "@/core/rbac/permissions";
import { listAcademicYears } from "@/modules/catalogs/service";
import { listHrIndexes } from "@/modules/hr-indexes/service";
import { requirePageUser } from "../../access";
import { HrIndexesView } from "./hr-indexes-view";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function HrIndexesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("reports:view");
  await requirePageUser("org_units:view");

  const params = await searchParams;
  const yearParam = first(params.year).trim() || undefined;

  const [data, years] = await Promise.all([
    listHrIndexes(user, { academicYearId: yearParam }),
    listAcademicYears(user),
  ]);

  return (
    <HrIndexesView
      academicYear={data.academicYear}
      years={years}
      rows={data.rows}
      summary={data.summary}
      canEdit={hasPermission(user, "org_units:edit")}
      canExport={hasPermission(user, "reports:export")}
    />
  );
}
