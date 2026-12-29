export const numberFa = new Intl.NumberFormat("fa-IR");

export function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

export function signedNumberFa(val: number): string {
  if (val > 0) return `+${numberFa.format(val)}`;
  if (val < 0) return `−${numberFa.format(Math.abs(val))}`;
  return "۰";
}

export const ANALYSIS_FILTERS_STORAGE_KEY = "payesh:analysis-filters:v1";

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
    roleLabel: string;
    disciplineName: string | null;
    requiredHours: number;
    assignedHours: number;
    diffHours: number;
  }>;
}
