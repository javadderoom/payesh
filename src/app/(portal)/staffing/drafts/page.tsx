import {
  loadStaffingPageData,
  type StaffingSearchParams,
} from "../load-workbench";
import { StaffingWorkbench } from "../staffing-workbench";

export default async function StaffingDraftsPage({
  searchParams,
}: {
  searchParams: Promise<StaffingSearchParams>;
}) {
  const params = await searchParams;
  const loaded = await loadStaffingPageData(params);

  return (
    <StaffingWorkbench
      key={loaded.data.academicYear?.id ?? "none"}
      {...loaded}
      section="drafts"
    />
  );
}
