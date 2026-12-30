"use client";

import { AlertTriangle } from "lucide-react";
import {
  DISCIPLINE_TIER_LABELS,
  GENDER_MATCH_LABELS,
  POOL_SOURCE_LABELS,
  TEACHING_TRACK_LABELS,
  type DisciplineMatchTier,
  type GenderMatchLevel,
  type PoolSource,
  type TeachingTrack,
  type TeachingTrackMatchLevel,
} from "@/modules/staffing/matcher";

export function TierBadge({ tier }: { tier: DisciplineMatchTier }) {
  const styles: Record<DisciplineMatchTier, string> = {
    direct: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    qualified: "bg-sky-50 text-sky-700 ring-sky-200/70",
    historical: "bg-amber-50 text-amber-800 ring-amber-200/70",
    unrelated: "bg-rose-50 text-rose-700 ring-rose-200/70",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${styles[tier]}`}
    >
      {DISCIPLINE_TIER_LABELS[tier]}
    </span>
  );
}

export function GenderBadge({ level }: { level: GenderMatchLevel }) {
  if (level === "exact") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
        {GENDER_MATCH_LABELS.exact}
      </span>
    );
  }
  if (level === "mismatch") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/70">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        {GENDER_MATCH_LABELS.mismatch}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-200/70">
      {GENDER_MATCH_LABELS.compatible}
    </span>
  );
}

export function PoolBadge({ source }: { source: PoolSource }) {
  if (source === "none") return null;
  const cls =
    source === "manual"
      ? "bg-violet-50 text-violet-700 ring-violet-200/70"
      : "bg-purple-50 text-purple-700 ring-purple-200/70";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${cls}`}
    >
      {POOL_SOURCE_LABELS[source]}
    </span>
  );
}

export function TeachingTrackBadge({
  level,
  slotTrack,
  candidateTrack,
}: {
  level: TeachingTrackMatchLevel;
  slotTrack?: TeachingTrack;
  candidateTrack?: TeachingTrack | null;
}) {
  if (!slotTrack || slotTrack === "general") return null;
  const slotLabel = TEACHING_TRACK_LABELS[slotTrack];
  if (level === "exact") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
        رده منطبق: {slotLabel}
      </span>
    );
  }
  if (level === "mismatch") {
    const candLabel = candidateTrack
      ? TEACHING_TRACK_LABELS[candidateTrack]
      : "سایر";
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/70">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        عدم تطابق رده ({candLabel} ≠ {slotLabel})
      </span>
    );
  }
  return null;
}
