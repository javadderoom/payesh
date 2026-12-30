export const numberFa = new Intl.NumberFormat("fa-IR");

export function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

export function signedNumberFa(val: number): string {
  if (val > 0) return `+${numberFa.format(val)}`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))}`;
  return "۰";
}

export const LEGACY_ANALYSIS_FILTERS_STORAGE_KEY = "payesh:analysis-filters:v1";
export const ANALYSIS_FILTERS_STORAGE_KEY = "payesh:analysis-filters:v2";

export const MIN_STUDENT_OPTIONS = [0, 30, 50, 100] as const;

export interface NoiseFilterState {
  excludeNonPublic: boolean;
  excludeZeroStudentUnits: boolean;
  minStudents: number;
  excludeZeroQuotaRoles: boolean;
  effectiveRatioOverride: number | null; // null = per-row DB effectiveRatio
  reconcileSameGroup: boolean;
}

export const RAW_NOISE_STATE: NoiseFilterState = {
  excludeNonPublic: false,
  excludeZeroStudentUnits: false,
  minStudents: 0,
  excludeZeroQuotaRoles: false,
  effectiveRatioOverride: 100,
  reconcileSameGroup: false,
};

/** Default preset requested by user: hide common non-actionable noise, reversible in 1 click. */
export const LOW_NOISE_EXCLUDED_THEMES: readonly string[] = ["services"];
export const LOW_NOISE_STATE: NoiseFilterState = {
  excludeNonPublic: true,
  excludeZeroStudentUnits: true,
  minStudents: 0,
  excludeZeroQuotaRoles: true,
  effectiveRatioOverride: null,
  reconcileSameGroup: true,
};

export interface ThemeOption {
  key: string;
  label: string;
  shortageHours: number;
  surplusHours: number;
}

export interface DisciplineOption {
  key: string;
  label: string;
  roleLabel: string;
  themeKey: string;
  themeLabel: string;
  shortageHours: number;
  surplusHours: number;
}

export interface DrilldownState {
  title: string;
  kind: "shortage" | "surplus";
  rows: Array<{
    key: string;
    orgUnitId: string;
    unitCode: string;
    unitName: string;
    governanceType?: string | null;
    studentCount?: number;
    roleLabel: string;
    disciplineName: string | null;
    requiredHours: number;
    assignedHours: number;
    diffHours: number;
  }>;
}
