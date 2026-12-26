import { redirect } from "next/navigation";
import {
  firstParam,
  loadStaffingPageData,
  type StaffingSearchParams,
} from "./load-workbench";
import { StaffingWorkbench } from "./staffing-workbench";

export default async function StaffingPage({
  searchParams,
}: {
  searchParams: Promise<StaffingSearchParams>;
}) {
  const params = await searchParams;
  const legacyTab = firstParam(params.tab);
  if (legacyTab === "candidates") redirect("/staffing/candidates");
  if (legacyTab === "drafts") redirect("/staffing/drafts");
  if (legacyTab === "analysis") redirect("/reports/analysis");

  const loaded = await loadStaffingPageData(params);
  const rawUnitType = firstParam(params.unitType);

  return (
    <StaffingWorkbench
      {...loaded}
      section="slots"
      initialFilters={{
        slotSearch: firstParam(params.search),
        slotUnitType:
          rawUnitType === "admin_unit" || rawUnitType === "all"
            ? rawUnitType
            : "school",
        slotEducationLevel: firstParam(params.educationLevel),
        slotGender: firstParam(params.gender),
        slotRole: firstParam(params.role),
        slotDisciplineId: firstParam(params.disciplineId),
        onlyUnmatched: firstParam(params.onlyUnmatched) === "1",
      }}
    />
  );
}
