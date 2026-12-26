import {
  firstParam,
  loadStaffingPageData,
  type StaffingSearchParams,
} from "../load-workbench";
import { StaffingWorkbench } from "../staffing-workbench";

export default async function StaffingCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<StaffingSearchParams>;
}) {
  const params = await searchParams;
  const loaded = await loadStaffingPageData(params);
  const rawPool = firstParam(params.poolFilter);
  const rawCapacity = firstParam(params.capacity);

  return (
    <StaffingWorkbench
      {...loaded}
      section="candidates"
      initialFilters={{
        candSearch: firstParam(params.search),
        candPoolFilter:
          rawPool === "any_pool" ||
          rawPool === "manual_pool" ||
          rawPool === "auto_pool" ||
          rawPool === "non_pool"
            ? rawPool
            : "all",
        candCapacity:
          rawCapacity === "all" || rawCapacity === "has_draft"
            ? rawCapacity
            : "available",
        includeInactiveCand: firstParam(params.includeInactive) === "1",
      }}
    />
  );
}
