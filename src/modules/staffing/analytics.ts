import { ROLE_TYPE_LABELS, type RoleType } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import type { HrIndexRow } from "@/modules/hr-indexes/shared";
import {
  getQuotaPressureRows,
  matchSlotToHrIndex,
  type QuotaPressureRow,
} from "./hr-index-mapping";
import {
  roundHours,
  type OpenSlotItem,
  type PoolSource,
  type StaffCandidateItem,
  type StaffingBalanceMode,
  type TeachingTrack,
} from "./matcher";
import { slotCategoryKey } from "./service-types";

export interface SurplusSlotItem {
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
  activeObligatedHours: number;
  activeNonObligatedHours: number;
  activeAssignedHours: number;
  draftAssignedHours: number;
  officialSurplusHours: number;
  simulatedSurplusHours: number;
}

export interface AnalyticsBucket {
  key: string;
  label: string;
  hours: number;
  rows: number;
  sharePercent: number;
}

export interface ShortageDisciplineRow {
  key: string;
  roleType: RoleType;
  teachingTrack?: TeachingTrack;
  positionIds?: string[];
  positionTitles?: string[];
  teachingDisciplineId: string | null;
  label: string;
  sublabel: string;
  hours: number;
  rows: number;
}

export interface UnitRankingRow {
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  educationLevel: string | null;
  genderType: string | null;
  governanceType?: string | null;
  studentCount?: number;
  poolSource: PoolSource;
  hours: number;
  rows: number;
  obligatedHours: number;
  nonObligatedHours: number;
  hasNoNeed: boolean;
}

export interface OverlapRow {
  key: string;
  roleType: RoleType;
  teachingTrack?: TeachingTrack;
  positionIds?: string[];
  positionTitles?: string[];
  teachingDisciplineId: string | null;
  disciplineName: string | null;
  label: string;
  schoolShortageHours: number;
  schoolSurplusHours: number;
  adminSurplusHours: number;
  totalSurplusHours: number;
  matchableHours: number;
}

export interface LoadBucketRow {
  key: "non_obligated_only" | "under_24" | "exact_24" | "range_25_36" | "over_36";
  label: string;
  people: number;
  obligatedHours: number;
  nonObligatedHours: number;
}

export interface StatusFlagRow {
  key: string;
  label: string;
  people: number;
  hours: number;
}

export interface AnalysisNoiseOptions {
  excludeNonPublic?: boolean;
  excludeZeroStudentUnits?: boolean;
  minStudents?: number;
  excludeZeroQuotaRoles?: boolean;
  hrIndexRows?: readonly HrIndexRow[];
  effectiveRatioOverride?: number | null;
  reconcileSameGroup?: boolean;
}

export interface HiddenNoiseSummary {
  shortageHours: number;
  shortageRows: number;
  surplusHours: number;
  surplusRows: number;
  reconciledHours: number;
  quotaBlockedShortageHours: number;
  quotaBlockedShortageRows: number;
}

export interface StaffingAnalytics {
  hiddenSummary: HiddenNoiseSummary;
  quotaPressureRows: QuotaPressureRow[];
  totals: {
    schoolShortageHours: number;
    schoolShortageRows: number;
    adminShortageHours: number;
    adminShortageRows: number;
    totalShortageHours: number;
    schoolSurplusHours: number;
    schoolSurplusRows: number;
    adminSurplusHours: number;
    adminSurplusRows: number;
    totalSurplusHours: number;
    netHours: number;
    totalMatchableHours: number;
    schoolObligatedHours: number;
    schoolNonObligatedHours: number;
    adminObligatedHours: number;
    adminNonObligatedHours: number;
  };
  shortage: {
    byTheme: AnalyticsBucket[];
    byRole: AnalyticsBucket[];
    byEducationLevel: AnalyticsBucket[];
    byGender: AnalyticsBucket[];
    byDepth: AnalyticsBucket[];
    byMatchability: AnalyticsBucket[];
    topDisciplines: ShortageDisciplineRow[];
    topSchools: UnitRankingRow[];
    adminUnits: UnitRankingRow[];
  };
  surplus: {
    schoolByOrigin: AnalyticsBucket[];
    schoolByRole: AnalyticsBucket[];
    schoolByEducationLevel: AnalyticsBucket[];
    schoolTopDisciplines: ShortageDisciplineRow[];
    topSchools: UnitRankingRow[];
    adminByUnit: UnitRankingRow[];
  };
  overlaps: OverlapRow[];
  workforce: {
    assignedPeopleCount: number;
    loadBuckets: LoadBucketRow[];
    statusFlags: StatusFlagRow[];
  };
}

function slotShortageForMode(slot: OpenSlotItem, mode: StaffingBalanceMode): number {
  return mode === "official" ? slot.officialShortageHours : slot.simulatedShortageHours;
}

function slotSurplusForMode(slot: SurplusSlotItem, mode: StaffingBalanceMode): number {
  return mode === "official" ? slot.officialSurplusHours : slot.simulatedSurplusHours;
}

export function formatSlotPositionLabel(
  slot: Pick<OpenSlotItem, "roleType" | "positionTitles">
): string {
  const titles = slot.positionTitles?.filter(Boolean) ?? [];
  if (titles.length > 0) {
    return Array.from(new Set(titles)).join(" / ");
  }
  return ROLE_TYPE_LABELS[slot.roleType] ?? slot.roleType;
}

export function classifyShortageTheme(
  slot: Pick<OpenSlotItem, "roleType" | "disciplineName" | "positionTitles">
): {
  key: string;
  label: string;
} {
  const disc = normalizePersianText(slot.disciplineName ?? "");
  const titlesText = normalizePersianText((slot.positionTitles ?? []).join(" "));
  if (/خدمات|سرایدار|نگهبان/.test(disc)) {
    return { key: "services", label: "خدمات و پشتیبانی" };
  }
  if (
    slot.roleType !== "teacher" &&
    (/مربی بهداشت|مراقب سلامت|سلامت و بهداشت/.test(disc) ||
      (/بهداشت|سلامت/.test(disc) && !/تاسیسات|ساختمان/.test(disc)))
  ) {
    return { key: "health", label: "مراقب سلامت / بهداشت" };
  }
  if (slot.roleType === "principal") {
    return { key: "principal", label: "مدیر" };
  }
  if (slot.roleType === "vice_principal") {
    return { key: "vice_principal", label: "معاون" };
  }
  if (slot.roleType === "counselor" || /مشاور/.test(disc)) {
    return { key: "counselor", label: "مشاور" };
  }
  if (slot.roleType === "parvareshi_trainer" || /پرورشی/.test(disc)) {
    return { key: "parvareshi", label: "مربی پرورشی" };
  }
  if (
    slot.roleType === "admin_staff" ||
    /سایرپرسنل اداری|امور اداری|دفتری/.test(disc)
  ) {
    return { key: "admin_staff", label: "اداری / دفتری مدرسه" };
  }
  if (
    /هنرآموز|استادکار/.test(titlesText) ||
    /تاسیسات|تعمیر|موتور|برق|طراحی و دوخت|منسوجات|حسابداری|کامپیوتر|الکترونیک|مکانیک|ساختمان|کشاورزی|فناوری اطلاعات|گرافیک|شبکه|الکتروتکنیک|چوب|تولید|جوشکاری|صنایع|طلا|آشپز/.test(
      disc
    )
  ) {
    return { key: "vocational", label: "مهارتی / فنی و کاردانش" };
  }
  return { key: "general_teaching", label: "دروس آموزشی عمومی و نظری" };
}

function buildBuckets<T>(
  items: readonly T[],
  keyLabelFn: (item: T) => { key: string; label: string },
  valueFn: (item: T) => number
): AnalyticsBucket[] {
  const map = new Map<string, { label: string; hours: number; rows: number }>();
  let total = 0;
  for (const item of items) {
    const val = valueFn(item);
    if (val <= 0) continue;
    total = roundHours(total + val);
    const { key, label } = keyLabelFn(item);
    const cur = map.get(key) ?? { label, hours: 0, rows: 0 };
    cur.hours = roundHours(cur.hours + val);
    cur.rows += 1;
    map.set(key, cur);
  }
  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      label: v.label,
      hours: v.hours,
      rows: v.rows,
      sharePercent: total > 0 ? Math.round((v.hours / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.hours - a.hours);
}

function buildDisciplineRows<
  T extends {
    roleType: RoleType;
    teachingTrack?: TeachingTrack;
    positionTitles?: string[];
    teachingDisciplineId: string | null;
    disciplineKey: string;
    disciplineName: string | null;
  },
>(items: readonly T[], valueFn: (item: T) => number): ShortageDisciplineRow[] {
  const map = new Map<string, ShortageDisciplineRow>();
  const titlesByKey = new Map<string, Set<string>>();
  for (const item of items) {
    const val = valueFn(item);
    if (val <= 0) continue;
    const key = slotCategoryKey(item);
    const roleLabel = ROLE_TYPE_LABELS[item.roleType] ?? item.roleType;
    let titleSet = titlesByKey.get(key);
    if (!titleSet) {
      titleSet = new Set();
      titlesByKey.set(key, titleSet);
    }
    for (const t of item.positionTitles ?? []) {
      if (t) titleSet.add(t);
    }
    const mergedTitle =
      titleSet.size > 0 ? Array.from(titleSet).join(" / ") : roleLabel;
    const cur = map.get(key);
    if (cur) {
      cur.hours = roundHours(cur.hours + val);
      cur.rows += 1;
      cur.sublabel = item.disciplineName ? mergedTitle : "سمت غیرتدریسی";
    } else {
      map.set(key, {
        key,
        roleType: item.roleType,
        teachingTrack: item.teachingTrack,
        teachingDisciplineId: item.teachingDisciplineId,
        label: item.disciplineName ?? mergedTitle,
        sublabel: item.disciplineName ? mergedTitle : "سمت غیرتدریسی",
        hours: roundHours(val),
        rows: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
}

function isNonPublicGovernance(governanceType?: string | null): boolean {
  const norm = normalizePersianText(governanceType ?? "");
  return /غیردولتی/.test(norm);
}

/**
 * Resolve canonical HRM TeachingGroup equivalence for known label mismatches
 * between `needHours` and `signifDetails` inside the same school (optional mode).
 */
export function resolveEquivalentDisciplineGroup(
  slot: Pick<OpenSlotItem, "roleType" | "disciplineName">
): string | null {
  if (slot.roleType !== "teacher") return null;
  const norm = normalizePersianText(slot.disciplineName ?? "").trim();
  if (!norm) return null;
  if (/^تربیت\s*بدنی(\s*\(.*\))?$/.test(norm)) return "grp::pe";
  if (/^(ریاضی|ریاضیات(\s*\(.*\))?)$/.test(norm)) return "grp::math";
  if (/^(علوم\s*اجتماعی|مطالعات\s*اجتماعی(\s*\(.*\))?)$/.test(norm)) {
    return "grp::social";
  }
  if (/^(زیست\s*شناسی|سلامت\s*و\s*بهداشت)$/.test(norm)) return "grp::bio_health";
  if (/^حسابداری(\s*مالی)?$/.test(norm)) return "grp::accounting";
  return null;
}

function buildUnitRankings<
  T extends {
    orgUnitId: string;
    unitCode: string;
    unitName: string;
    unitType: "school" | "admin_unit";
    unitSubtype: string | null;
    educationLevel: string | null;
    genderType: string | null;
    governanceType?: string | null;
    studentCount?: number;
    poolSource: PoolSource;
    requiredHours: number;
  },
>(
  items: readonly T[],
  valueFn: (item: T) => number,
  obFn?: (item: T) => number,
  nobFn?: (item: T) => number
): UnitRankingRow[] {
  const map = new Map<string, UnitRankingRow>();
  for (const item of items) {
    const val = valueFn(item);
    if (val <= 0) continue;
    const ob = obFn ? obFn(item) : 0;
    const nob = nobFn ? nobFn(item) : 0;
    const cur = map.get(item.orgUnitId);
    if (cur) {
      cur.hours = roundHours(cur.hours + val);
      cur.rows += 1;
      cur.obligatedHours = roundHours(cur.obligatedHours + ob);
      cur.nonObligatedHours = roundHours(cur.nonObligatedHours + nob);
      if (item.requiredHours > 0) cur.hasNoNeed = false;
    } else {
      map.set(item.orgUnitId, {
        orgUnitId: item.orgUnitId,
        unitCode: item.unitCode,
        unitName: item.unitName,
        unitType: item.unitType,
        unitSubtype: item.unitSubtype,
        educationLevel: item.educationLevel,
        genderType: item.genderType,
        governanceType: item.governanceType,
        studentCount: item.studentCount,
        poolSource: item.poolSource,
        hours: roundHours(val),
        rows: 1,
        obligatedHours: roundHours(ob),
        nonObligatedHours: roundHours(nob),
        hasNoNeed: item.requiredHours <= 0,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
}

function classifyStatusFlag(candidate: StaffCandidateItem): { key: string; label: string } | null {
  const emp = normalizePersianText(candidate.employmentStatus ?? "");
  const cur = normalizePersianText(candidate.currentStatus ?? "");
  const combined = `${emp} ${cur}`;
  if (/بازنشست/.test(combined)) return { key: "retired", label: "بازنشسته دارای ابلاغ فعال" };
  if (/استعلاجی/.test(combined)) return { key: "sick_leave", label: "مرخصی استعلاجی" };
  if (/زایمان/.test(combined)) return { key: "maternity_leave", label: "مرخصی زایمان" };
  if (/مرخصی/.test(combined)) return { key: "other_leave", label: "سایر مرخصی‌ها" };
  if (/مامور|مأمور/.test(combined)) return { key: "seconded", label: "مأمور به سایر دستگاه‌ها" };
  if (!candidate.isActivelyWorking) {
    return { key: "inactive_other", label: candidate.currentStatus ?? candidate.employmentStatus ?? "سایر غیرشاغل" };
  }
  return null;
}

/**
 * Pure categorization engine summarizing shortages, surpluses, same-discipline
 * reallocation overlaps, personnel load distribution, and data quality alerts.
 */
export function buildStaffingAnalytics(input: {
  openSlots: readonly OpenSlotItem[];
  surplusSlots: readonly SurplusSlotItem[];
  candidates: readonly StaffCandidateItem[];
  mode: StaffingBalanceMode;
  excludedThemes?: readonly string[];
  excludedDisciplineKeys?: readonly string[];
  noiseOptions?: AnalysisNoiseOptions;
}): StaffingAnalytics {
  const {
    openSlots,
    surplusSlots,
    candidates,
    mode,
    excludedThemes,
    excludedDisciplineKeys,
    noiseOptions,
  } = input;
  const excludedSet = new Set(excludedThemes ?? []);
  const excludedDiscSet = new Set(excludedDisciplineKeys ?? []);
  const hrIndexRows = noiseOptions?.hrIndexRows ?? [];
  const effectiveRatioOverride = noiseOptions?.effectiveRatioOverride ?? null;
  const excludeZeroQuotaRoles = Boolean(noiseOptions?.excludeZeroQuotaRoles);
  const excludeNonPublic = Boolean(noiseOptions?.excludeNonPublic);
  const excludeZeroStudentUnits = Boolean(noiseOptions?.excludeZeroStudentUnits);
  const minStudents = Math.max(0, noiseOptions?.minStudents ?? 0);
  const reconcileSameGroup = Boolean(noiseOptions?.reconcileSameGroup);

  let quotaBlockedShortageHours = 0;
  let quotaBlockedShortageRows = 0;

  const isIncluded = (
    s: Pick<
      OpenSlotItem,
      | "roleType"
      | "teachingTrack"
      | "positionIds"
      | "disciplineName"
      | "disciplineKey"
      | "governanceType"
      | "studentCount"
    >,
    checkQuota = false
  ) => {
    const themeKey = classifyShortageTheme(s).key;
    if (excludedSet.size > 0 && excludedSet.has(themeKey)) {
      return false;
    }
    if (excludedDiscSet.size > 0 && excludedDiscSet.has(slotCategoryKey(s))) {
      return false;
    }
    if (excludeNonPublic && isNonPublicGovernance(s.governanceType)) {
      return false;
    }
    const stu = s.studentCount;
    if (stu !== undefined) {
      if (excludeZeroStudentUnits && stu <= 0) return false;
      if (minStudents > 0 && stu < minStudents) return false;
    }
    if (checkQuota && excludeZeroQuotaRoles && hrIndexRows.length > 0) {
      const match = matchSlotToHrIndex(s, hrIndexRows, effectiveRatioOverride);
      if (match?.isExhausted) {
        return false;
      }
    }
    return true;
  };

  // Base active-mode totals before exclusions (for transparent hiddenSummary reporting).
  const baseSchoolShort = openSlots.filter(
    (s) => s.unitType === "school" && slotShortageForMode(s, mode) > 0
  );
  const baseAdminShort = openSlots.filter(
    (s) => s.unitType === "admin_unit" && slotShortageForMode(s, mode) > 0
  );
  const baseSchoolSurp = surplusSlots.filter(
    (s) => s.unitType === "school" && slotSurplusForMode(s, mode) > 0
  );
  const baseAdminSurp = surplusSlots.filter(
    (s) => s.unitType === "admin_unit" && slotSurplusForMode(s, mode) > 0
  );

  // Measure quota-blocked hours across base slots that pass non-quota filters.
  const quotaPressureRows = getQuotaPressureRows(
    hrIndexRows,
    baseSchoolShort,
    (s) => slotShortageForMode(s, mode),
    effectiveRatioOverride
  );
  if (excludeZeroQuotaRoles && hrIndexRows.length > 0) {
    for (const s of [...baseSchoolShort, ...baseAdminShort]) {
      const themeKey = classifyShortageTheme(s).key;
      if (excludedSet.has(themeKey)) continue;
      if (excludedDiscSet.has(slotCategoryKey(s))) continue;
      if (excludeNonPublic && isNonPublicGovernance(s.governanceType)) continue;
      const stu = s.studentCount;
      if (stu !== undefined) {
        if (excludeZeroStudentUnits && stu <= 0) continue;
        if (minStudents > 0 && stu < minStudents) continue;
      }
      const match = matchSlotToHrIndex(s, hrIndexRows, effectiveRatioOverride);
      if (match?.isExhausted) {
        quotaBlockedShortageHours = roundHours(
          quotaBlockedShortageHours + slotShortageForMode(s, mode)
        );
        quotaBlockedShortageRows += 1;
      }
    }
  }

  let schoolShortSlots = baseSchoolShort.filter((s) => isIncluded(s, true));
  const adminShortSlots = baseAdminShort.filter((s) => isIncluded(s, true));
  let schoolSurpSlots = baseSchoolSurp.filter((s) => isIncluded(s, false));
  const adminSurpSlots = baseAdminSurp.filter((s) => isIncluded(s, false));

  const preReconcileShortHours = roundHours(
    schoolShortSlots.reduce((s, r) => s + slotShortageForMode(r, mode), 0) +
      adminShortSlots.reduce((s, r) => s + slotShortageForMode(r, mode), 0)
  );
  const preReconcileShortRows = schoolShortSlots.length + adminShortSlots.length;
  const preReconcileSurpHours = roundHours(
    schoolSurpSlots.reduce((s, r) => s + slotSurplusForMode(r, mode), 0) +
      adminSurpSlots.reduce((s, r) => s + slotSurplusForMode(r, mode), 0)
  );
  const preReconcileSurpRows = schoolSurpSlots.length + adminSurpSlots.length;

  const baseShortHours = roundHours(
    baseSchoolShort.reduce((s, r) => s + slotShortageForMode(r, mode), 0) +
      baseAdminShort.reduce((s, r) => s + slotShortageForMode(r, mode), 0)
  );
  const baseShortRows = baseSchoolShort.length + baseAdminShort.length;
  const baseSurpHours = roundHours(
    baseSchoolSurp.reduce((s, r) => s + slotSurplusForMode(r, mode), 0) +
      baseAdminSurp.reduce((s, r) => s + slotSurplusForMode(r, mode), 0)
  );
  const baseSurpRows = baseSchoolSurp.length + baseAdminSurp.length;

  // Optional same-unit TeachingGroup equivalence reconciliation (non-destructive).
  let reconciledHours = 0;
  if (reconcileSameGroup && schoolShortSlots.length > 0 && schoolSurpSlots.length > 0) {
    const shortAdj = new Map<string, number>();
    const surpAdj = new Map<string, number>();
    const shortByGroup = new Map<string, OpenSlotItem[]>();
    const surpByGroup = new Map<string, SurplusSlotItem[]>();

    for (const s of schoolShortSlots) {
      const grp = resolveEquivalentDisciplineGroup(s);
      if (!grp) continue;
      const gKey = `${s.orgUnitId}::${s.teachingTrack ?? "general"}::${grp}`;
      const bucket = shortByGroup.get(gKey);
      if (bucket) bucket.push(s);
      else shortByGroup.set(gKey, [s]);
    }
    for (const s of schoolSurpSlots) {
      const grp = resolveEquivalentDisciplineGroup(s);
      if (!grp) continue;
      const gKey = `${s.orgUnitId}::${s.teachingTrack ?? "general"}::${grp}`;
      const bucket = surpByGroup.get(gKey);
      if (bucket) bucket.push(s);
      else surpByGroup.set(gKey, [s]);
    }

    for (const [gKey, sList] of shortByGroup) {
      const pList = surpByGroup.get(gKey);
      if (!pList || pList.length === 0) continue;
      const totalShort = roundHours(
        sList.reduce((sum, item) => sum + slotShortageForMode(item, mode), 0)
      );
      const totalSurp = roundHours(
        pList.reduce((sum, item) => sum + slotSurplusForMode(item, mode), 0)
      );
      let rem = Math.min(totalShort, totalSurp);
      if (rem <= 0) continue;
      reconciledHours = roundHours(reconciledHours + rem);

      let remShort = rem;
      for (const item of [...sList].sort(
        (a, b) => slotShortageForMode(b, mode) - slotShortageForMode(a, mode)
      )) {
        if (remShort <= 0) break;
        const cur = slotShortageForMode(item, mode);
        const take = Math.min(cur, remShort);
        shortAdj.set(item.key, roundHours(cur - take));
        remShort = roundHours(remShort - take);
      }

      let remSurp = rem;
      for (const item of [...pList].sort(
        (a, b) => slotSurplusForMode(b, mode) - slotSurplusForMode(a, mode)
      )) {
        if (remSurp <= 0) break;
        const cur = slotSurplusForMode(item, mode);
        const take = Math.min(cur, remSurp);
        surpAdj.set(item.key, roundHours(cur - take));
        remSurp = roundHours(remSurp - take);
      }
    }

    if (reconciledHours > 0) {
      schoolShortSlots = schoolShortSlots
        .map((item) => {
          if (!shortAdj.has(item.key)) return item;
          const nextHrs = shortAdj.get(item.key)!;
          return mode === "official"
            ? { ...item, officialShortageHours: nextHrs }
            : { ...item, simulatedShortageHours: nextHrs };
        })
        .filter((item) => slotShortageForMode(item, mode) > 0);
      schoolSurpSlots = schoolSurpSlots
        .map((item) => {
          if (!surpAdj.has(item.key)) return item;
          const nextHrs = surpAdj.get(item.key)!;
          return mode === "official"
            ? { ...item, officialSurplusHours: nextHrs }
            : { ...item, simulatedSurplusHours: nextHrs };
        })
        .filter((item) => slotSurplusForMode(item, mode) > 0);
    }
  }

  const hiddenSummary: HiddenNoiseSummary = {
    shortageHours: Math.max(0, roundHours(baseShortHours - preReconcileShortHours)),
    shortageRows: Math.max(0, baseShortRows - preReconcileShortRows),
    surplusHours: Math.max(0, roundHours(baseSurpHours - preReconcileSurpHours)),
    surplusRows: Math.max(0, baseSurpRows - preReconcileSurpRows),
    reconciledHours,
    quotaBlockedShortageHours,
    quotaBlockedShortageRows,
  };

  const schoolShortageHours = roundHours(
    schoolShortSlots.reduce((s, r) => s + slotShortageForMode(r, mode), 0)
  );
  const adminShortageHours = roundHours(
    adminShortSlots.reduce((s, r) => s + slotShortageForMode(r, mode), 0)
  );
  const schoolSurplusHours = roundHours(
    schoolSurpSlots.reduce((s, r) => s + slotSurplusForMode(r, mode), 0)
  );
  const adminSurplusHours = roundHours(
    adminSurpSlots.reduce((s, r) => s + slotSurplusForMode(r, mode), 0)
  );

  // Build exact (roleType, disciplineKey, teachingTrack) overlap matrix.
  const overlapMap = new Map<
    string,
    {
      roleType: RoleType;
      teachingTrack?: TeachingTrack;
      positionTitles: Set<string>;
      teachingDisciplineId: string | null;
      disciplineName: string | null;
      schoolShortageHours: number;
      schoolSurplusHours: number;
      adminSurplusHours: number;
    }
  >();

  const ensureOverlap = (item: {
    roleType: RoleType;
    teachingTrack?: TeachingTrack;
    positionTitles?: string[];
    teachingDisciplineId: string | null;
    disciplineKey: string;
    disciplineName: string | null;
  }) => {
    const key = slotCategoryKey(item);
    let cur = overlapMap.get(key);
    if (!cur) {
      cur = {
        roleType: item.roleType,
        teachingTrack: item.teachingTrack,
        positionTitles: new Set(),
        teachingDisciplineId: item.teachingDisciplineId,
        disciplineName: item.disciplineName,
        schoolShortageHours: 0,
        schoolSurplusHours: 0,
        adminSurplusHours: 0,
      };
      overlapMap.set(key, cur);
    }
    for (const t of item.positionTitles ?? []) {
      if (t) cur.positionTitles.add(t);
    }
    return cur;
  };

  for (const s of schoolShortSlots) {
    const cur = ensureOverlap(s);
    cur.schoolShortageHours = roundHours(
      cur.schoolShortageHours + slotShortageForMode(s, mode)
    );
  }
  for (const s of schoolSurpSlots) {
    const cur = ensureOverlap(s);
    cur.schoolSurplusHours = roundHours(
      cur.schoolSurplusHours + slotSurplusForMode(s, mode)
    );
  }
  for (const s of adminSurpSlots) {
    const cur = ensureOverlap(s);
    cur.adminSurplusHours = roundHours(
      cur.adminSurplusHours + slotSurplusForMode(s, mode)
    );
  }

  const overlaps: OverlapRow[] = Array.from(overlapMap.entries())
    .map(([key, v]) => {
      const totalSurplusHours = roundHours(
        v.schoolSurplusHours + v.adminSurplusHours
      );
      const positionTitles = Array.from(v.positionTitles);
      const roleLabel = formatSlotPositionLabel({
        roleType: v.roleType,
        positionTitles,
      });
      return {
        key,
        roleType: v.roleType,
        teachingTrack: v.teachingTrack,
        positionTitles,
        teachingDisciplineId: v.teachingDisciplineId,
        disciplineName: v.disciplineName,
        label: v.disciplineName ? `${roleLabel} · ${v.disciplineName}` : roleLabel,
        schoolShortageHours: v.schoolShortageHours,
        schoolSurplusHours: v.schoolSurplusHours,
        adminSurplusHours: v.adminSurplusHours,
        totalSurplusHours,
        matchableHours: roundHours(
          Math.min(v.schoolShortageHours, totalSurplusHours)
        ),
      };
    })
    .filter((row) => row.schoolShortageHours > 0 && row.totalSurplusHours > 0)
    .sort((a, b) => b.matchableHours - a.matchableHours);

  const totalMatchableHours = roundHours(
    overlaps.reduce((s, r) => s + r.matchableHours, 0)
  );

  // Workforce obligated-hour load buckets & active hour splits.
  let schoolObligatedHours = 0;
  let schoolNonObligatedHours = 0;
  let adminObligatedHours = 0;
  let adminNonObligatedHours = 0;
  let assignedPeopleCount = 0;

  const loadMeta: Record<LoadBucketRow["key"], LoadBucketRow> = {
    under_24: {
      key: "under_24",
      label: "۱ تا ۲۳ ساعت موظف (دارای ساعت آزاد)",
      people: 0,
      obligatedHours: 0,
      nonObligatedHours: 0,
    },
    exact_24: {
      key: "exact_24",
      label: "دقیقاً ۲۴ ساعت موظف",
      people: 0,
      obligatedHours: 0,
      nonObligatedHours: 0,
    },
    range_25_36: {
      key: "range_25_36",
      label: "۲۵ تا ۳۶ ساعت موظف (مدیر / معاون / اداری)",
      people: 0,
      obligatedHours: 0,
      nonObligatedHours: 0,
    },
    over_36: {
      key: "over_36",
      label: "بالای ۳۶ ساعت موظف (نیازمند بررسی)",
      people: 0,
      obligatedHours: 0,
      nonObligatedHours: 0,
    },
    non_obligated_only: {
      key: "non_obligated_only",
      label: "فقط ساعت غیرموظف",
      people: 0,
      obligatedHours: 0,
      nonObligatedHours: 0,
    },
  };

  const flagMap = new Map<string, StatusFlagRow>();

  for (const c of candidates) {
    const activeAssigns = c.currentAssignments.filter((a) =>
      mode === "official" ? a.status === "active" : a.status === "active" || a.status === "draft"
    );
    if (activeAssigns.length === 0) continue;

    assignedPeopleCount += 1;
    let personOb = 0;
    let personNob = 0;

    for (const a of activeAssigns) {
      personOb = roundHours(personOb + a.obligatedHours);
      personNob = roundHours(personNob + a.nonObligatedHours);
      if (a.unitType === "school") {
        schoolObligatedHours = roundHours(schoolObligatedHours + a.obligatedHours);
        schoolNonObligatedHours = roundHours(
          schoolNonObligatedHours + a.nonObligatedHours
        );
      } else {
        adminObligatedHours = roundHours(adminObligatedHours + a.obligatedHours);
        adminNonObligatedHours = roundHours(
          adminNonObligatedHours + a.nonObligatedHours
        );
      }
    }

    const bucketKey: LoadBucketRow["key"] =
      personOb === 0
        ? "non_obligated_only"
        : personOb < 24
          ? "under_24"
          : personOb === 24
            ? "exact_24"
            : personOb <= 36
              ? "range_25_36"
              : "over_36";
    loadMeta[bucketKey].people += 1;
    loadMeta[bucketKey].obligatedHours = roundHours(
      loadMeta[bucketKey].obligatedHours + personOb
    );
    loadMeta[bucketKey].nonObligatedHours = roundHours(
      loadMeta[bucketKey].nonObligatedHours + personNob
    );

    const flag = classifyStatusFlag(c);
    if (flag) {
      const cur = flagMap.get(flag.key) ?? {
        key: flag.key,
        label: flag.label,
        people: 0,
        hours: 0,
      };
      cur.people += 1;
      cur.hours = roundHours(cur.hours + personOb + personNob);
      flagMap.set(flag.key, cur);
    }
  }

  return {
    hiddenSummary,
    quotaPressureRows,
    totals: {
      schoolShortageHours,
      schoolShortageRows: schoolShortSlots.length,
      adminShortageHours,
      adminShortageRows: adminShortSlots.length,
      totalShortageHours: roundHours(schoolShortageHours + adminShortageHours),
      schoolSurplusHours,
      schoolSurplusRows: schoolSurpSlots.length,
      adminSurplusHours,
      adminSurplusRows: adminSurpSlots.length,
      totalSurplusHours: roundHours(schoolSurplusHours + adminSurplusHours),
      netHours: roundHours(
        schoolSurplusHours +
          adminSurplusHours -
          (schoolShortageHours + adminShortageHours)
      ),
      totalMatchableHours,
      schoolObligatedHours,
      schoolNonObligatedHours,
      adminObligatedHours,
      adminNonObligatedHours,
    },
    shortage: {
      byTheme: buildBuckets(schoolShortSlots, classifyShortageTheme, (s) =>
        slotShortageForMode(s, mode)
      ),
      byRole: buildBuckets(
        schoolShortSlots,
        (s) => ({
          key: s.roleType,
          label: ROLE_TYPE_LABELS[s.roleType] ?? s.roleType,
        }),
        (s) => slotShortageForMode(s, mode)
      ),
      byEducationLevel: buildBuckets(
        schoolShortSlots,
        (s) => ({
          key: s.educationLevel ?? "__unknown__",
          label: s.educationLevel ?? "نامشخص",
        }),
        (s) => slotShortageForMode(s, mode)
      ),
      byGender: buildBuckets(
        schoolShortSlots,
        (s) => ({
          key: s.genderType ?? "__unknown__",
          label: s.genderType ?? "نامشخص",
        }),
        (s) => slotShortageForMode(s, mode)
      ),
      byDepth: buildBuckets(
        schoolShortSlots,
        (s) =>
          s.activeAssignedHours === 0
            ? { key: "empty", label: "کاملاً خالی (۰ ساعت ابلاغ)" }
            : { key: "partial", label: "نیمه‌پر (بخشی ابلاغ‌شده)" },
        (s) => slotShortageForMode(s, mode)
      ),
      byMatchability: buildBuckets(
        schoolShortSlots,
        (s) =>
          s.directOrQualifiedCount > 0
            ? { key: "direct_or_qualified", label: "دارای کاندیدای اصلی / صلاحیت" }
            : s.matchedCandidatesCount > 0
              ? { key: "historical_only", label: "فقط سابقه تدریس قبلی" }
              : { key: "unmatched", label: "بدون کاندیدای هم‌رشته" },
        (s) => slotShortageForMode(s, mode)
      ),
      topDisciplines: buildDisciplineRows(schoolShortSlots, (s) =>
        slotShortageForMode(s, mode)
      ).slice(0, 15),
      topSchools: buildUnitRankings(schoolShortSlots, (s) =>
        slotShortageForMode(s, mode)
      ).slice(0, 10),
      adminUnits: buildUnitRankings(adminShortSlots, (s) =>
        slotShortageForMode(s, mode)
      ),
    },
    surplus: {
      schoolByOrigin: buildBuckets(
        schoolSurpSlots,
        (s) =>
          s.requiredHours <= 0
            ? { key: "no_need", label: "بدون نیاز ثبت‌شده" }
            : { key: "over_assigned", label: "تخصیص بیشتر از نیاز" },
        (s) => slotSurplusForMode(s, mode)
      ),
      schoolByRole: buildBuckets(
        schoolSurpSlots,
        (s) => ({
          key: s.roleType,
          label: ROLE_TYPE_LABELS[s.roleType] ?? s.roleType,
        }),
        (s) => slotSurplusForMode(s, mode)
      ),
      schoolByEducationLevel: buildBuckets(
        schoolSurpSlots,
        (s) => ({
          key: s.educationLevel ?? "__unknown__",
          label: s.educationLevel ?? "نامشخص",
        }),
        (s) => slotSurplusForMode(s, mode)
      ),
      schoolTopDisciplines: buildDisciplineRows(schoolSurpSlots, (s) =>
        slotSurplusForMode(s, mode)
      ).slice(0, 12),
      topSchools: buildUnitRankings(
        schoolSurpSlots,
        (s) => slotSurplusForMode(s, mode),
        (s) => s.activeObligatedHours,
        (s) => s.activeNonObligatedHours
      ).slice(0, 10),
      adminByUnit: buildUnitRankings(
        adminSurpSlots,
        (s) => slotSurplusForMode(s, mode),
        (s) => s.activeObligatedHours,
        (s) => s.activeNonObligatedHours
      ),
    },
    overlaps,
    workforce: {
      assignedPeopleCount,
      loadBuckets: [
        loadMeta.under_24,
        loadMeta.exact_24,
        loadMeta.range_25_36,
        loadMeta.over_36,
        loadMeta.non_obligated_only,
      ],
      statusFlags: Array.from(flagMap.values()).sort((a, b) => b.hours - a.hours),
    },
  };
}
