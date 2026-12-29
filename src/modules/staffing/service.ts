import type { SessionUser } from "@/core/auth/types";
import { requirePermission } from "@/core/rbac/permissions";
import {
  emptyWorkbenchData,
  type DraftAssignmentRow,
  type StaffingWorkbenchData,
  type StaffingWorkbenchSummary,
} from "./service-types";
import { aggregateWorkbenchData } from "./workbench-aggregators";
import {
  loadWorkbenchRawData,
  selectWorkbenchAcademicYear,
} from "./workbench-loaders";

export type {
  DraftAssignmentRow,
  StaffingWorkbenchData,
  StaffingWorkbenchSummary,
};

/**
 * Load all data required for the bidirectional `/staffing` workbench in parallel.
 * Reconciles official school shortage hours directly against `unit_staffing_needs`
 * minus active `assignments`, matching dashboard and `school_staffing_balance` semantics.
 */
export async function getStaffingWorkbenchData(
  actor: SessionUser | null | undefined,
  options: { academicYearId?: string } = {}
): Promise<StaffingWorkbenchData> {
  requirePermission(actor, "org_units:view");
  requirePermission(actor, "personnel:view");

  const selectedYear = await selectWorkbenchAcademicYear(options.academicYearId);
  if (!selectedYear) {
    return emptyWorkbenchData();
  }

  const raw = await loadWorkbenchRawData(selectedYear.id);
  const aggregated = aggregateWorkbenchData(raw);

  return {
    academicYear: selectedYear,
    ...aggregated,
  };
}
