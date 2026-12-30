import {
  DEFAULT_BASE_OBLIGATED_HOURS,
  REDUCED_BASE_OBLIGATED_HOURS,
  REDUCED_HOURS_SERVICE_YEARS_THRESHOLD,
  type AssignmentStatus,
  type RoleType,
} from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";

export type PoolSource = "manual" | "auto" | "none";
export type DisciplineMatchTier = "direct" | "qualified" | "historical" | "unrelated";
export type GenderMatchLevel = "exact" | "compatible" | "mismatch";
export type TeachingTrack = "honaramooz" | "ostadkar" | "general";
export type TeachingTrackMatchLevel = "exact" | "compatible" | "mismatch";
export type StaffingBalanceMode = "official" | "simulated" | "draft_only";
export type ObligatedTargetSource =
  | "yearly_profile"
  | "personnel_default"
  | "service_years_20"
  | "base_24";

export const TARGET_SOURCE_LABELS: Record<ObligatedTargetSource, string> = {
  yearly_profile: "پروفایل سالانه",
  personnel_default: "پیش‌فرض پرونده",
  service_years_20: "برآورد سابقه (≥۲۰ سال)",
  base_24: "برآورد پایه ۲۴",
};

export interface PoolResolutionUnit {
  unitType: "school" | "admin_unit";
  isPoolUnit: boolean | null;
  requiredHours: number;
  activeAssignmentCount: number;
}

export interface OpenSlotItem {
  key: string;
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  educationLevel: string | null;
  genderType: string | null;
  governanceType?: string | null;
  annexStatus?: string | null;
  studentCount?: number;
  isPoolUnit: boolean | null;
  poolSource: PoolSource;
  roleType: RoleType;
  teachingTrack?: TeachingTrack;
  positionIds?: string[];
  positionTitles?: string[];
  teachingDisciplineId: string | null;
  disciplineKey: string;
  disciplineName: string | null;
  requiredHours: number;
  activeAssignedHours: number;
  draftAssignedHours: number;
  officialShortageHours: number;
  simulatedShortageHours: number;
  matchedCandidatesCount: number;
  directOrQualifiedCount: number;
}

export interface CandidateAssignmentItem {
  id: string;
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  isPoolUnit: boolean | null;
  poolSource: PoolSource;
  roleType: RoleType;
  positionId: string | null;
  positionTitle: string | null;
  teachingDisciplineId: string | null;
  disciplineName: string | null;
  decreeNumber: string | null;
  obligatedHours: number;
  nonObligatedHours: number;
  status: AssignmentStatus;
}

export interface StaffCandidateItem {
  id: string;
  nationalCode: string;
  personnelCode: string | null;
  fullName: string;
  gender: string | null;
  employmentStatus: string;
  currentStatus: string | null;
  isActivelyWorking: boolean;
  primaryPositionRoleType: RoleType | null;
  primaryPostTitle?: string | null;
  teachingJobFamily?: string | null;
  teachingTrack?: TeachingTrack | null;
  primaryDisciplineId: string | null;
  primaryDisciplineName: string | null;
  currentDisciplineId: string | null;
  currentDisciplineName: string | null;
  qualifiedDisciplineIds: string[];
  qualifiedDisciplineNames: string[];
  qualifiedRoles: RoleType[];
  historicalDisciplineIds: string[];
  historicalDisciplineNames: string[];
  historicalRoleTypes: RoleType[];
  obligatedTarget: number;
  targetSource: ObligatedTargetSource;
  isTargetEstimated: boolean;
  assignedActiveObligated: number;
  assignedActiveNonObligated: number;
  assignedActiveNonPoolObligated: number;
  poolActiveObligated: number;
  assignedDraftObligated: number;
  assignedDraftNonObligated: number;
  availableHoursOfficial: number;
  availableHoursSimulated: number;
  officialGap: number;
  isPoolMember: boolean;
  poolSource: PoolSource;
  currentAssignments: CandidateAssignmentItem[];
  matchedSlotsCount: number;
}

export interface MatchResult {
  disciplineTier: DisciplineMatchTier;
  disciplineScore: number;
  genderMatch: GenderMatchLevel;
  genderScore: number;
  teachingTrackMatch: TeachingTrackMatchLevel;
  isActivelyWorking: boolean;
  isPoolMember: boolean;
  poolSource: PoolSource;
  freeHours: number;
}

export interface CandidateMatchResult extends MatchResult {
  candidate: StaffCandidateItem;
}

export interface SlotMatchResult extends MatchResult {
  slot: OpenSlotItem;
}

export interface MatchOptions {
  mode: StaffingBalanceMode;
  allowedTiers?: readonly DisciplineMatchTier[];
  includeUnrelated?: boolean;
  genderFilter?: "all" | "compatible" | "exact";
  poolFilter?: "all" | "any_pool" | "manual_pool" | "auto_pool" | "non_pool";
  includeFullLoad?: boolean;
  includeInactive?: boolean;
}

const TIER_SCORES: Record<DisciplineMatchTier, number> = {
  direct: 4,
  qualified: 3,
  historical: 2,
  unrelated: 0,
};

const GENDER_SCORES: Record<GenderMatchLevel, number> = {
  exact: 2,
  compatible: 1,
  mismatch: 0,
};

const POOL_PRIORITY: Record<PoolSource, number> = {
  manual: 2,
  auto: 1,
  none: 0,
};

const INACTIVE_STATUS_RE =
  /مرخصی|بازنشست|انفصال|استعفا|فوت|معلق|قطع\s*همکاری|بدون\s*حقوق|غایب/;

export const DISCIPLINE_TIER_LABELS: Record<DisciplineMatchTier, string> = {
  direct: "مستقیم",
  qualified: "صلاحیت",
  historical: "سابقه تدریس",
  unrelated: "غیرمرتبط",
};

export const GENDER_MATCH_LABELS: Record<GenderMatchLevel, string> = {
  exact: "هم‌جنس",
  compatible: "مختلط / نامشخص",
  mismatch: "عدم تطابق جنسیت",
};

export const TEACHING_TRACK_LABELS: Record<TeachingTrack, string> = {
  honaramooz: "هنرآموز",
  ostadkar: "استادکار",
  general: "دبیر / آموزگار",
};

export const POOL_SOURCE_LABELS: Record<PoolSource, string> = {
  manual: "استخر دستی",
  auto: "استخر خودکار",
  none: "واحد عادی",
};

/** Classify a position title or job family into a vocational teaching track when applicable. */
export function resolveTeachingTrackFromTitle(
  value: string | null | undefined
): TeachingTrack | null {
  const norm = normalizePersianText(value ?? "").trim();
  if (!norm || norm === "-") return null;
  if (norm.includes("استادکار")) return "ostadkar";
  if (norm.includes("هنرآموز")) return "honaramooz";
  return null;
}

/** Resolve the canonical teaching track for a slot based on its role and position titles. */
export function resolveSlotTeachingTrack(
  roleType: RoleType,
  positionTitles?: readonly (string | null | undefined)[]
): TeachingTrack {
  if (roleType !== "teacher" || !positionTitles || positionTitles.length === 0) {
    return "general";
  }
  for (const title of positionTitles) {
    const track = resolveTeachingTrackFromTitle(title);
    if (track) return track;
  }
  return "general";
}

/**
 * Resolve a candidate's employment teaching track.
 * Checks `primaryPostTitle` and `teachingJobFamily` for explicit vocational tracks
 * (`هنرآموز` / `استادکار`) before falling back to `"general"` when post/family data exists.
 */
export function resolveCandidateTeachingTrack(input: {
  primaryPostTitle?: string | null;
  teachingJobFamily?: string | null;
  assignmentPositionTitles?: readonly (string | null | undefined)[];
}): TeachingTrack | null {
  const postTrack = resolveTeachingTrackFromTitle(input.primaryPostTitle);
  if (postTrack) return postTrack;
  const familyTrack = resolveTeachingTrackFromTitle(input.teachingJobFamily);
  if (familyTrack) return familyTrack;

  const hasPostOrFamily =
    Boolean(normalizePersianText(input.primaryPostTitle ?? "").trim().replace(/^-$/, "")) ||
    Boolean(normalizePersianText(input.teachingJobFamily ?? "").trim().replace(/^-$/, ""));
  if (hasPostOrFamily) return "general";

  if (input.assignmentPositionTitles && input.assignmentPositionTitles.length > 0) {
    for (const title of input.assignmentPositionTitles) {
      const asgTrack = resolveTeachingTrackFromTitle(title);
      if (asgTrack) return asgTrack;
    }
    if (
      input.assignmentPositionTitles.some((t) =>
        Boolean(normalizePersianText(t ?? "").trim())
      )
    ) {
      return "general";
    }
  }
  return null;
}

/** Evaluate vocational teaching track compatibility (`هنرآموز` ≠ `استادکار`). */
export function evaluateTeachingTrackMatch(
  slotTrack: TeachingTrack | undefined,
  candidateTrack: TeachingTrack | null | undefined
): TeachingTrackMatchLevel {
  if (!slotTrack || slotTrack === "general") {
    return "compatible";
  }
  if (candidateTrack === null || candidateTrack === undefined) {
    return "compatible";
  }
  if (candidateTrack === slotTrack) {
    return "exact";
  }
  return "mismatch";
}

/** Round numeric hour values safely to 2 decimal places to avoid float drift. */
export function roundHours(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/** Determine whether a unit acts as a staff pool under the 3-state manual flag + auto fallback. */
export function resolvePoolStatus(unit: PoolResolutionUnit): {
  isPoolMember: boolean;
  poolSource: PoolSource;
} {
  if (unit.isPoolUnit === true) {
    return { isPoolMember: true, poolSource: "manual" };
  }
  if (unit.isPoolUnit === false) {
    return { isPoolMember: false, poolSource: "none" };
  }
  if (
    unit.unitType === "admin_unit" &&
    unit.requiredHours <= 0 &&
    unit.activeAssignmentCount > 0
  ) {
    return { isPoolMember: true, poolSource: "auto" };
  }
  return { isPoolMember: false, poolSource: "none" };
}

/** Merge pool sources across a candidate's active assignments (manual > auto > none). */
export function highestPoolSource(sources: readonly PoolSource[]): PoolSource {
  let best: PoolSource = "none";
  for (const src of sources) {
    if (POOL_PRIORITY[src] > POOL_PRIORITY[best]) {
      best = src;
    }
  }
  return best;
}

/**
 * Resolve weekly obligated hours target.
 * Priority: yearly profile override > personnel default > service years (>= 20y -> 20h for teaching roles) > base 24h.
 */
export function resolveObligatedTarget(input: {
  yearlyProfileTarget: number | null;
  defaultObligatedHours: number | null;
  serviceYears?: number | null;
  isNonTeachingRole?: boolean;
}): {
  obligatedTarget: number;
  targetSource: ObligatedTargetSource;
  isTargetEstimated: boolean;
} {
  if (
    input.yearlyProfileTarget !== null &&
    Number.isFinite(input.yearlyProfileTarget)
  ) {
    return {
      obligatedTarget: roundHours(input.yearlyProfileTarget),
      targetSource: "yearly_profile",
      isTargetEstimated: false,
    };
  }
  if (
    input.defaultObligatedHours !== null &&
    Number.isFinite(input.defaultObligatedHours)
  ) {
    return {
      obligatedTarget: roundHours(input.defaultObligatedHours),
      targetSource: "personnel_default",
      isTargetEstimated: false,
    };
  }
  if (
    !input.isNonTeachingRole &&
    input.serviceYears !== null &&
    input.serviceYears !== undefined &&
    Number.isFinite(input.serviceYears) &&
    input.serviceYears >= REDUCED_HOURS_SERVICE_YEARS_THRESHOLD
  ) {
    return {
      obligatedTarget: REDUCED_BASE_OBLIGATED_HOURS,
      targetSource: "service_years_20",
      isTargetEstimated: true,
    };
  }
  return {
    obligatedTarget: DEFAULT_BASE_OBLIGATED_HOURS,
    targetSource: "base_24",
    isTargetEstimated: true,
  };
}

/** True when a staff member is actively working and not on leave / separated. */
export function isPersonnelActivelyWorking(
  employmentStatus: string | null | undefined,
  currentStatus: string | null | undefined
): boolean {
  const emp = normalizePersianText(employmentStatus ?? "");
  const cur = normalizePersianText(currentStatus ?? "");
  if (emp && !emp.includes("شاغل")) {
    return false;
  }
  if (emp && INACTIVE_STATUS_RE.test(emp)) {
    return false;
  }
  if (cur && INACTIVE_STATUS_RE.test(cur)) {
    return false;
  }
  return true;
}

/** Match a candidate's teaching discipline or non-teaching role against an open slot. */
export function evaluateDisciplineMatch(
  slot: Pick<OpenSlotItem, "roleType" | "teachingDisciplineId" | "teachingTrack">,
  candidate: Pick<
    StaffCandidateItem,
    | "primaryPositionRoleType"
    | "teachingTrack"
    | "primaryDisciplineId"
    | "currentDisciplineId"
    | "qualifiedDisciplineIds"
    | "qualifiedRoles"
    | "historicalDisciplineIds"
    | "historicalRoleTypes"
  >
): DisciplineMatchTier {
  if (
    evaluateTeachingTrackMatch(slot.teachingTrack, candidate.teachingTrack) ===
    "mismatch"
  ) {
    return "unrelated";
  }
  if (slot.teachingDisciplineId) {
    const discId = slot.teachingDisciplineId;
    if (
      candidate.currentDisciplineId === discId ||
      candidate.primaryDisciplineId === discId
    ) {
      return "direct";
    }
    if (candidate.qualifiedDisciplineIds.includes(discId)) {
      return "qualified";
    }
    if (candidate.historicalDisciplineIds.includes(discId)) {
      return "historical";
    }
    return "unrelated";
  }

  const role = slot.roleType;
  if (candidate.primaryPositionRoleType === role) {
    return "direct";
  }
  if (candidate.qualifiedRoles.includes(role)) {
    return "qualified";
  }
  if (candidate.historicalRoleTypes.includes(role)) {
    return "historical";
  }
  return "unrelated";
}

/** Evaluate gender compatibility without ever blocking placement outright. */
export function evaluateGenderMatch(
  unitGenderRaw: string | null | undefined,
  personGenderRaw: string | null | undefined
): GenderMatchLevel {
  const unitGender = normalizePersianText(unitGenderRaw ?? "");
  const personGender = normalizePersianText(personGenderRaw ?? "");

  if (!unitGender || !personGender || unitGender.includes("مختلط")) {
    return "compatible";
  }

  const isMale = /مرد|آقا|پسر/.test(personGender);
  const isFemale = /زن|خانم|دختر/.test(personGender);
  if (!isMale && !isFemale) {
    return "compatible";
  }

  const unitBoys = /پسر|مرد/.test(unitGender);
  const unitGirls = /دختر|زن/.test(unitGender);
  if (unitBoys && unitGirls) {
    return "compatible";
  }

  if (isMale) {
    if (unitBoys) return "exact";
    if (unitGirls) return "mismatch";
  }
  if (isFemale) {
    if (unitGirls) return "exact";
    if (unitBoys) return "mismatch";
  }
  return "compatible";
}

/** Compute the remaining free hours for a candidate under the selected calculation mode. */
export function candidateFreeHours(
  candidate: Pick<
    StaffCandidateItem,
    "availableHoursOfficial" | "availableHoursSimulated"
  >,
  mode: StaffingBalanceMode
): number {
  return mode === "official"
    ? candidate.availableHoursOfficial
    : candidate.availableHoursSimulated;
}

/** Compare two match results: discipline -> gender -> active -> pool -> free hours. */
export function compareMatchResults(a: MatchResult, b: MatchResult): number {
  if (a.disciplineScore !== b.disciplineScore) {
    return b.disciplineScore - a.disciplineScore;
  }
  if (a.genderScore !== b.genderScore) {
    return b.genderScore - a.genderScore;
  }
  if (a.isActivelyWorking !== b.isActivelyWorking) {
    return a.isActivelyWorking ? -1 : 1;
  }
  if (POOL_PRIORITY[a.poolSource] !== POOL_PRIORITY[b.poolSource]) {
    return POOL_PRIORITY[b.poolSource] - POOL_PRIORITY[a.poolSource];
  }
  return b.freeHours - a.freeHours;
}

function matchesPoolFilter(
  poolSource: PoolSource,
  poolFilter: MatchOptions["poolFilter"]
): boolean {
  if (!poolFilter || poolFilter === "all") return true;
  if (poolFilter === "any_pool") return poolSource !== "none";
  if (poolFilter === "manual_pool") return poolSource === "manual";
  if (poolFilter === "auto_pool") return poolSource === "auto";
  if (poolFilter === "non_pool") return poolSource === "none";
  return true;
}

function matchesGenderFilter(
  genderMatch: GenderMatchLevel,
  genderFilter: MatchOptions["genderFilter"]
): boolean {
  if (!genderFilter || genderFilter === "all") return true;
  if (genderFilter === "exact") return genderMatch === "exact";
  if (genderFilter === "compatible") {
    return genderMatch === "exact" || genderMatch === "compatible";
  }
  return true;
}

function isTierAllowed(
  tier: DisciplineMatchTier,
  options: MatchOptions
): boolean {
  if (options.allowedTiers && options.allowedTiers.length > 0) {
    return options.allowedTiers.includes(tier);
  }
  if (tier === "unrelated") {
    return Boolean(options.includeUnrelated);
  }
  return true;
}

/**
 * Rank staff candidates for a specific open slot.
 * Intentionally excludes distance, shift, and service years per district policy.
 */
export function matchCandidatesForSlot(
  slot: OpenSlotItem,
  candidates: readonly StaffCandidateItem[],
  options: MatchOptions
): CandidateMatchResult[] {
  const results: CandidateMatchResult[] = [];

  for (const candidate of candidates) {
    if (!options.includeInactive && !candidate.isActivelyWorking) {
      continue;
    }
    if (!matchesPoolFilter(candidate.poolSource, options.poolFilter)) {
      continue;
    }

    const freeHours = candidateFreeHours(candidate, options.mode);
    if (!options.includeFullLoad && freeHours <= 0) {
      continue;
    }

    const disciplineTier = evaluateDisciplineMatch(slot, candidate);
    if (!isTierAllowed(disciplineTier, options)) {
      continue;
    }

    const genderMatch = evaluateGenderMatch(slot.genderType, candidate.gender);
    if (!matchesGenderFilter(genderMatch, options.genderFilter)) {
      continue;
    }

    const teachingTrackMatch = evaluateTeachingTrackMatch(
      slot.teachingTrack,
      candidate.teachingTrack
    );

    results.push({
      candidate,
      disciplineTier,
      disciplineScore: TIER_SCORES[disciplineTier],
      genderMatch,
      genderScore: GENDER_SCORES[genderMatch],
      teachingTrackMatch,
      isActivelyWorking: candidate.isActivelyWorking,
      isPoolMember: candidate.isPoolMember,
      poolSource: candidate.poolSource,
      freeHours,
    });
  }

  return results.sort((a, b) => {
    const cmp = compareMatchResults(a, b);
    if (cmp !== 0) return cmp;
    return a.candidate.fullName.localeCompare(b.candidate.fullName, "fa");
  });
}

/**
 * Rank open slots for a specific staff candidate.
 * Intentionally excludes distance, shift, and service years per district policy.
 */
export function matchSlotsForCandidate(
  candidate: StaffCandidateItem,
  slots: readonly OpenSlotItem[],
  options: MatchOptions & { includeAdminUnits?: boolean; hideServices?: boolean }
): SlotMatchResult[] {
  const freeHours = candidateFreeHours(candidate, options.mode);
  const results: SlotMatchResult[] = [];

  for (const slot of slots) {
    if (!options.includeAdminUnits && slot.unitType === "admin_unit") {
      continue;
    }
    if (
      options.hideServices &&
      slot.disciplineName &&
      normalizePersianText(slot.disciplineName).includes("خدمات")
    ) {
      continue;
    }

    const shortage =
      options.mode === "official"
        ? slot.officialShortageHours
        : slot.simulatedShortageHours;
    if (shortage <= 0) {
      continue;
    }

    const disciplineTier = evaluateDisciplineMatch(slot, candidate);
    if (!isTierAllowed(disciplineTier, options)) {
      continue;
    }

    const genderMatch = evaluateGenderMatch(slot.genderType, candidate.gender);
    if (!matchesGenderFilter(genderMatch, options.genderFilter)) {
      continue;
    }

    const teachingTrackMatch = evaluateTeachingTrackMatch(
      slot.teachingTrack,
      candidate.teachingTrack
    );

    results.push({
      slot,
      disciplineTier,
      disciplineScore: TIER_SCORES[disciplineTier],
      genderMatch,
      genderScore: GENDER_SCORES[genderMatch],
      teachingTrackMatch,
      isActivelyWorking: candidate.isActivelyWorking,
      isPoolMember: candidate.isPoolMember,
      poolSource: candidate.poolSource,
      freeHours,
    });
  }

  return results.sort((a, b) => {
    if (a.disciplineScore !== b.disciplineScore) {
      return b.disciplineScore - a.disciplineScore;
    }
    if (a.genderScore !== b.genderScore) {
      return b.genderScore - a.genderScore;
    }
    const aShortage =
      options.mode === "official"
        ? a.slot.officialShortageHours
        : a.slot.simulatedShortageHours;
    const bShortage =
      options.mode === "official"
        ? b.slot.officialShortageHours
        : b.slot.simulatedShortageHours;
    if (aShortage !== bShortage) {
      return bShortage - aShortage;
    }
    return a.slot.unitName.localeCompare(b.slot.unitName, "fa");
  });
}
