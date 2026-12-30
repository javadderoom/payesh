import { normalizePersianText } from "@/core/normalization";
import {
  computeEffectiveQuota,
  type HrIndexQuotaScope,
  type HrIndexRow,
  type HrIndexStatus,
  type HrIndexUnit,
} from "@/modules/hr-indexes/shared";
import type { OpenSlotItem } from "./matcher";

export interface QuotaPressureRow {
  id: string;
  title: string;
  unit: HrIndexUnit;
  allocatedValue: number;
  usedValue: number;
  effectiveRatio: number;
  effectiveAllocated: number;
  effectiveRemaining: number;
  effectiveStatus: HrIndexStatus;
  quotaScope: HrIndexQuotaScope;
  blockedShortageHours: number;
  blockedShortageRows: number;
}

export interface SlotQuotaMatch {
  index: HrIndexRow;
  effectiveAllocated: number;
  effectiveRemaining: number;
  effectiveStatus: HrIndexStatus;
  ratio: number;
  isExhausted: boolean;
}

function isNonPublicGovernance(governanceType?: string | null): boolean {
  return /غیردولتی/.test(normalizePersianText(governanceType ?? ""));
}

function matchesScope(
  scope: HrIndexQuotaScope | undefined,
  slot: Pick<OpenSlotItem, "governanceType">
): boolean {
  const effectiveScope = scope ?? "all";
  if (effectiveScope === "non_obligated") return false;
  if (effectiveScope === "non_public") {
    return isNonPublicGovernance(slot.governanceType);
  }
  return true;
}

/**
 * Find the most specific DB-linked HR index row matching a shortage slot.
 * Priority: explicit `linkedPositionIds` match first, then `linkedRoleTypes`.
 * `quotaScope = "non_obligated"` never blocks obligated teaching-slot shortages.
 */
export function matchSlotToHrIndex(
  slot: Pick<OpenSlotItem, "roleType" | "positionIds" | "governanceType">,
  hrIndexRows: readonly HrIndexRow[],
  overrideRatio?: number | null
): SlotQuotaMatch | null {
  if (hrIndexRows.length === 0) return null;
  const slotPosIds = slot.positionIds ?? [];

  let matched: HrIndexRow | null = null;
  if (slotPosIds.length > 0) {
    matched =
      hrIndexRows.find((row) => {
        if (!matchesScope(row.quotaScope, slot)) return false;
        const linked = row.linkedPositionIds ?? [];
        return linked.length > 0 && slotPosIds.some((pid) => linked.includes(pid));
      }) ?? null;
  }

  if (!matched) {
    matched =
      hrIndexRows.find((row) => {
        if (!matchesScope(row.quotaScope, slot)) return false;
        const linkedRoles = row.linkedRoleTypes ?? [];
        return linkedRoles.includes(slot.roleType);
      }) ?? null;
  }

  if (!matched) return null;
  const quota = computeEffectiveQuota(matched, overrideRatio);
  const isExhausted =
    matched.allocatedValue > 0 &&
    (quota.effectiveStatus === "full" || quota.effectiveStatus === "exceeded");

  return {
    index: matched,
    effectiveAllocated: quota.effectiveAllocated,
    effectiveRemaining: quota.effectiveRemaining,
    effectiveStatus: quota.effectiveStatus,
    ratio: quota.ratio,
    isExhausted,
  };
}

/** Build effective quota pressure rows for every DB-linked HR index (with blocked hours). */
export function getQuotaPressureRows(
  hrIndexRows: readonly HrIndexRow[],
  shortageSlots: readonly OpenSlotItem[],
  shortageHoursFn: (slot: OpenSlotItem) => number,
  overrideRatio?: number | null
): QuotaPressureRow[] {
  const blockedMap = new Map<string, { hours: number; rows: number }>();

  for (const slot of shortageSlots) {
    const hrs = shortageHoursFn(slot);
    if (hrs <= 0) continue;
    const match = matchSlotToHrIndex(slot, hrIndexRows, overrideRatio);
    if (!match || !match.isExhausted) continue;
    const cur = blockedMap.get(match.index.id) ?? { hours: 0, rows: 0 };
    cur.hours = Math.round((cur.hours + hrs) * 100) / 100;
    cur.rows += 1;
    blockedMap.set(match.index.id, cur);
  }

  const rows: QuotaPressureRow[] = [];
  for (const row of hrIndexRows) {
    const isLinked =
      (row.linkedPositionIds?.length ?? 0) > 0 ||
      (row.linkedRoleTypes?.length ?? 0) > 0;
    if (!isLinked && row.allocatedValue <= 0 && row.usedValue <= 0) continue;
    if (!isLinked) continue;

    const quota = computeEffectiveQuota(row, overrideRatio);
    const blocked = blockedMap.get(row.id) ?? { hours: 0, rows: 0 };
    rows.push({
      id: row.id,
      title: row.title,
      unit: row.unit,
      allocatedValue: row.allocatedValue,
      usedValue: row.usedValue,
      effectiveRatio: quota.ratio,
      effectiveAllocated: quota.effectiveAllocated,
      effectiveRemaining: quota.effectiveRemaining,
      effectiveStatus: quota.effectiveStatus,
      quotaScope: row.quotaScope ?? "all",
      blockedShortageHours: blocked.hours,
      blockedShortageRows: blocked.rows,
    });
  }

  return rows.sort(
    (a, b) =>
      b.blockedShortageHours - a.blockedShortageHours ||
      a.effectiveRemaining - b.effectiveRemaining
  );
}
