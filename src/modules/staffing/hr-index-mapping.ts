import { normalizePersianText } from "@/core/normalization";
import type { HrIndexRow, HrIndexUnit } from "@/modules/hr-indexes/shared";

export interface ThemeQuotaHint {
  key: string;
  label: string;
  allocated: number;
  used: number;
  remaining: number;
  unit: HrIndexUnit;
}

const THEME_QUOTA_PATTERNS: ReadonlyArray<{
  key: string;
  unit: HrIndexUnit;
  pattern: RegExp;
}> = [
  {
    key: "parvareshi",
    unit: "person",
    pattern: /مربی پرورشی|معاون\/مربی پرورشی/,
  },
  {
    key: "counselor",
    unit: "person",
    pattern: /مشاور مدارس/,
  },
  {
    key: "health",
    unit: "person",
    pattern: /مراقب سلامت/,
  },
  {
    key: "non_public_principal",
    unit: "person",
    pattern: /مدیر غیردولتی/,
  },
];

/**
 * Derive live district quota hints per analysis theme from DB-backed HR index rows.
 * Never mixes person and hour units and never hardcodes quota numbers.
 */
export function getThemeQuotaHints(
  rows: readonly HrIndexRow[]
): Record<string, ThemeQuotaHint> {
  const hints: Record<string, ThemeQuotaHint> = {};
  for (const row of rows) {
    const title = normalizePersianText(row.title);
    for (const def of THEME_QUOTA_PATTERNS) {
      if (row.unit !== def.unit) continue;
      if (!def.pattern.test(title)) continue;
      const existing = hints[def.key];
      if (existing) {
        existing.allocated += row.allocatedValue;
        existing.used += row.usedValue;
        existing.remaining += row.remainingValue;
      } else {
        hints[def.key] = {
          key: def.key,
          label: row.title,
          allocated: row.allocatedValue,
          used: row.usedValue,
          remaining: row.remainingValue,
          unit: row.unit,
        };
      }
    }
  }
  return hints;
}

/**
 * Theme keys whose active district HR index quota is strictly allocated and exhausted
 * (allocated > 0 and remaining <= 0). Excludes `non_public_principal`, which is handled
 * separately by the `excludeNonPublic` school toggle.
 */
export function getZeroQuotaThemes(rows: readonly HrIndexRow[]): string[] {
  const hints = getThemeQuotaHints(rows);
  return Object.values(hints)
    .filter(
      (hint) =>
        hint.key !== "non_public_principal" &&
        hint.allocated > 0 &&
        hint.remaining <= 0
    )
    .map((hint) => hint.key);
}
