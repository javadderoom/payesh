import { ROLE_TYPE_LABELS, type RoleType } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import {
  roundHours,
  type OpenSlotItem,
  type PoolSource,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "./matcher";

export interface SurplusSlotItem {
  key: string;
  orgUnitId: string;
  unitCode: string;
  unitName: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  educationLevel: string | null;
  genderType: string | null;
  isPoolUnit: boolean | null;
  poolSource: PoolSource;
  roleType: RoleType;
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

export interface StaffingAnalytics {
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

export function classifyShortageTheme(
  slot: Pick<OpenSlotItem, "roleType" | "disciplineName">
): {
  key: string;
  label: string;
} {
  const disc = normalizePersianText(slot.disciplineName ?? "");
  if (/خدمات|سرایدار|نگهبان/.test(disc)) {
    return { key: "services", label: "خدمات و پشتیبانی" };
  }
  if (
    /مربی بهداشت|مراقب سلامت|سلامت و بهداشت/.test(disc) ||
    (/بهداشت|سلامت/.test(disc) && !/تاسیسات|ساختمان/.test(disc))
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

function buildDisciplineRows<T extends { roleType: RoleType; teachingDisciplineId: string | null; disciplineKey: string; disciplineName: string | null }>(
  items: readonly T[],
  valueFn: (item: T) => number
): ShortageDisciplineRow[] {
  const map = new Map<string, ShortageDisciplineRow>();
  for (const item of items) {
    const val = valueFn(item);
    if (val <= 0) continue;
    const key = `${item.roleType}::${item.disciplineKey}`;
    const roleLabel = ROLE_TYPE_LABELS[item.roleType] ?? item.roleType;
    const cur = map.get(key);
    if (cur) {
      cur.hours = roundHours(cur.hours + val);
      cur.rows += 1;
    } else {
      map.set(key, {
        key,
        roleType: item.roleType,
        teachingDisciplineId: item.teachingDisciplineId,
        label: item.disciplineName ?? roleLabel,
        sublabel: item.disciplineName ? roleLabel : "سمت غیرتدریسی",
        hours: roundHours(val),
        rows: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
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
}): StaffingAnalytics {
  const {
    openSlots,
    surplusSlots,
    candidates,
    mode,
    excludedThemes,
    excludedDisciplineKeys,
  } = input;
  const excludedSet = new Set(excludedThemes ?? []);
  const excludedDiscSet = new Set(excludedDisciplineKeys ?? []);
  const isIncluded = (
    s: Pick<OpenSlotItem, "roleType" | "disciplineName" | "disciplineKey">
  ) => {
    if (excludedSet.size > 0 && excludedSet.has(classifyShortageTheme(s).key)) {
      return false;
    }
    if (
      excludedDiscSet.size > 0 &&
      excludedDiscSet.has(`${s.roleType}::${s.disciplineKey}`)
    ) {
      return false;
    }
    return true;
  };

  const schoolShortSlots = openSlots.filter(
    (s) => s.unitType === "school" && slotShortageForMode(s, mode) > 0 && isIncluded(s)
  );
  const adminShortSlots = openSlots.filter(
    (s) => s.unitType === "admin_unit" && slotShortageForMode(s, mode) > 0 && isIncluded(s)
  );
  const schoolSurpSlots = surplusSlots.filter(
    (s) => s.unitType === "school" && slotSurplusForMode(s, mode) > 0 && isIncluded(s)
  );
  const adminSurpSlots = surplusSlots.filter(
    (s) => s.unitType === "admin_unit" && slotSurplusForMode(s, mode) > 0 && isIncluded(s)
  );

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

  // Build exact (roleType, disciplineKey) overlap matrix.
  const overlapMap = new Map<
    string,
    {
      roleType: RoleType;
      teachingDisciplineId: string | null;
      disciplineName: string | null;
      schoolShortageHours: number;
      schoolSurplusHours: number;
      adminSurplusHours: number;
    }
  >();

  const ensureOverlap = (item: {
    roleType: RoleType;
    teachingDisciplineId: string | null;
    disciplineKey: string;
    disciplineName: string | null;
  }) => {
    const key = `${item.roleType}::${item.disciplineKey}`;
    let cur = overlapMap.get(key);
    if (!cur) {
      cur = {
        roleType: item.roleType,
        teachingDisciplineId: item.teachingDisciplineId,
        disciplineName: item.disciplineName,
        schoolShortageHours: 0,
        schoolSurplusHours: 0,
        adminSurplusHours: 0,
      };
      overlapMap.set(key, cur);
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
      const roleLabel = ROLE_TYPE_LABELS[v.roleType] ?? v.roleType;
      return {
        key,
        roleType: v.roleType,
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
