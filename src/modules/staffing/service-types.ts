import type { RoleType } from "@/core/domain-constants";
import type { SurplusSlotItem } from "./analytics";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  TeachingTrack,
} from "./matcher";

export const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

export interface DraftAssignmentRow {
  id: string;
  academicYearId: string;
  personnelId: string;
  fullName: string;
  nationalCode: string;
  gender: string | null;
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  unitGenderType: string | null;
  roleType: RoleType;
  positionId: string | null;
  positionTitle: string | null;
  teachingDisciplineId: string | null;
  disciplineName: string | null;
  decreeNumber: string | null;
  obligatedHours: number;
  nonObligatedHours: number;
  totalHours: number;
  notes: string | null;
  updatedAt: string;
}

export interface StaffingWorkbenchSummary {
  schoolOpenSlotCount: number;
  schoolOfficialShortageHours: number;
  schoolSimulatedShortageHours: number;
  schoolDraftCoveredCount: number;
  adminOpenSlotCount: number;
  adminOfficialShortageHours: number;
  availableStaffCount: number;
  availableOfficialHours: number;
  availableSimulatedHours: number;
  poolStaffCount: number;
  poolHoursTotal: number;
  manualPoolStaffCount: number;
  manualPoolHours: number;
  autoPoolStaffCount: number;
  autoPoolHours: number;
  unmatchedSchoolSlotCount: number;
  draftCount: number;
  draftHoursTotal: number;
}

export interface StaffingWorkbenchData {
  academicYear: { id: string; code: string; title: string; isCurrent: boolean } | null;
  openSlots: OpenSlotItem[];
  surplusSlots: SurplusSlotItem[];
  candidates: StaffCandidateItem[];
  draftAssignments: DraftAssignmentRow[];
  summary: StaffingWorkbenchSummary;
}

export function slotKey(
  orgUnitId: string,
  roleType: RoleType,
  disciplineKey: string,
  teachingTrack?: TeachingTrack
): string {
  const base = `${orgUnitId}::${roleType}::${disciplineKey}`;
  return teachingTrack && teachingTrack !== "general"
    ? `${base}::${teachingTrack}`
    : base;
}

export function slotCategoryKey(slot: {
  roleType: RoleType;
  disciplineKey: string;
  teachingTrack?: TeachingTrack;
}): string {
  const base = `${slot.roleType}::${slot.disciplineKey}`;
  return slot.teachingTrack && slot.teachingTrack !== "general"
    ? `${base}::${slot.teachingTrack}`
    : base;
}

export function emptyWorkbenchData(): StaffingWorkbenchData {
  return {
    academicYear: null,
    openSlots: [],
    surplusSlots: [],
    candidates: [],
    draftAssignments: [],
    summary: {
      schoolOpenSlotCount: 0,
      schoolOfficialShortageHours: 0,
      schoolSimulatedShortageHours: 0,
      schoolDraftCoveredCount: 0,
      adminOpenSlotCount: 0,
      adminOfficialShortageHours: 0,
      availableStaffCount: 0,
      availableOfficialHours: 0,
      availableSimulatedHours: 0,
      poolStaffCount: 0,
      poolHoursTotal: 0,
      manualPoolStaffCount: 0,
      manualPoolHours: 0,
      autoPoolStaffCount: 0,
      autoPoolHours: 0,
      unmatchedSchoolSlotCount: 0,
      draftCount: 0,
      draftHoursTotal: 0,
    },
  };
}
