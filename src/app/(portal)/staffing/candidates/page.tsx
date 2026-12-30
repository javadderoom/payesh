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

  const initialFilters = {
    candSearch: firstParam(params.search),
    candPoolFilter: (rawPool === "any_pool" ||
    rawPool === "manual_pool" ||
    rawPool === "auto_pool" ||
    rawPool === "non_pool"
      ? rawPool
      : "all") as "all" | "any_pool" | "manual_pool" | "auto_pool" | "non_pool",
    candCapacity: (rawCapacity === "all" || rawCapacity === "has_draft"
      ? rawCapacity
      : "available") as "available" | "all" | "has_draft",
    includeInactiveCand: firstParam(params.includeInactive) === "1",
  };

  return (
    <StaffingWorkbench
      key={`${loaded.data.academicYear?.id ?? "none"}:${JSON.stringify(initialFilters)}`}
      {...loaded}
      section="candidates"
      initialFilters={initialFilters}
    />
  );
}
