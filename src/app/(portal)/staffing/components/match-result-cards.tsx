"use client";

import Link from "next/link";
import { BookmarkPlus } from "lucide-react";
import { Button } from "glisse";
import {
  GenderBadge,
  PoolBadge,
  TeachingTrackBadge,
  TierBadge,
} from "@/components/staffing/match-badges";
import { formatSlotPositionLabel } from "@/modules/staffing/analytics";
import {
  TARGET_SOURCE_LABELS,
  type CandidateMatchResult,
  type OpenSlotItem,
  type SlotMatchResult,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import { InlineAssignForm } from "./inline-assign-form";

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

export function CandidateMatchCard({
  match,
  slot,
  academicYearId,
  mode,
  canEdit,
  expanded,
  qualifying,
  onToggleExpand,
  onQualify,
  onAssignSuccess,
}: {
  match: CandidateMatchResult;
  slot: OpenSlotItem;
  academicYearId: string;
  mode: StaffingBalanceMode;
  canEdit: boolean;
  expanded: boolean;
  qualifying: boolean;
  onToggleExpand: () => void;
  onQualify: () => void;
  onAssignSuccess: () => void;
}) {
  const canAddQual =
    canEdit &&
    Boolean(slot.teachingDisciplineId) &&
    (match.disciplineTier === "historical" ||
      match.disciplineTier === "unrelated");

  return (
    <article className="rounded-2xl border border-white/80 bg-white/75 p-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/personnel/${match.candidate.id}`}
              className="text-sm font-semibold text-sky-800 hover:underline"
            >
              {match.candidate.fullName}
            </Link>
            <TierBadge tier={match.disciplineTier} />
            <TeachingTrackBadge
              level={match.teachingTrackMatch}
              slotTrack={slot.teachingTrack}
              candidateTrack={match.candidate.teachingTrack}
            />
            <GenderBadge level={match.genderMatch} />
            <PoolBadge source={match.poolSource} />
            {!match.isActivelyWorking ? (
              <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                {match.candidate.currentStatus ?? match.candidate.employmentStatus}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
            <span dir="ltr" className="inline-block">
              {match.candidate.nationalCode}
            </span>
            <span>
              رشته:{" "}
              {match.candidate.currentDisciplineName ??
                match.candidate.primaryDisciplineName ??
                "—"}
            </span>
            <span>
              آزاد:{" "}
              <strong className="text-slate-900">{hoursFa(match.freeHours)}</strong>
              {match.candidate.poolActiveObligated > 0
                ? ` (${numberFa.format(match.candidate.poolActiveObligated)} در استخر)`
                : ""}
            </span>
            {match.candidate.isTargetEstimated ? (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                {TARGET_SOURCE_LABELS[match.candidate.targetSource]}
              </span>
            ) : null}
          </div>
          {match.candidate.currentAssignments.length > 0 ? (
            <p className="text-[11px] text-slate-500">
              فعلی:{" "}
              {match.candidate.currentAssignments
                .map(
                  (a) =>
                    `${a.unitName} (${numberFa.format(a.obligatedHours + a.nonObligatedHours)}س${a.status === "draft" ? " پیش‌نویس" : ""})`
                )
                .join("، ")}
            </p>
          ) : null}
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {canAddQual && slot.teachingDisciplineId ? (
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={qualifying}
                onClick={onQualify}
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                ثبت صلاحیت
              </Button>
            ) : null}
            <Button
              type="button"
              variant={expanded ? "glass" : "filled"}
              size="sm"
              onClick={onToggleExpand}
            >
              {expanded ? "بستن" : "ثبت ابلاغ"}
            </Button>
          </div>
        ) : null}
      </div>

      {expanded && canEdit ? (
        <InlineAssignForm
          academicYearId={academicYearId}
          slot={slot}
          candidate={match.candidate}
          tier={match.disciplineTier}
          mode={mode}
          onSuccess={onAssignSuccess}
          onCancel={onToggleExpand}
        />
      ) : null}
    </article>
  );
}

export function SlotMatchCard({
  match,
  candidate,
  academicYearId,
  mode,
  canEdit,
  expanded,
  qualifying,
  onToggleExpand,
  onQualify,
  onAssignSuccess,
}: {
  match: SlotMatchResult;
  candidate: StaffCandidateItem;
  academicYearId: string;
  mode: StaffingBalanceMode;
  canEdit: boolean;
  expanded: boolean;
  qualifying: boolean;
  onToggleExpand: () => void;
  onQualify: () => void;
  onAssignSuccess: () => void;
}) {
  const shortage =
    mode === "official"
      ? match.slot.officialShortageHours
      : match.slot.simulatedShortageHours;
  const canAddQual =
    canEdit &&
    Boolean(match.slot.teachingDisciplineId) &&
    (match.disciplineTier === "historical" ||
      match.disciplineTier === "unrelated");

  return (
    <article className="rounded-2xl border border-white/80 bg-white/75 p-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/org-units/${match.slot.orgUnitId}`}
              className="text-sm font-semibold text-sky-800 hover:underline"
            >
              {match.slot.unitName}
            </Link>
            <TierBadge tier={match.disciplineTier} />
            <TeachingTrackBadge
              level={match.teachingTrackMatch}
              slotTrack={match.slot.teachingTrack}
              candidateTrack={candidate.teachingTrack}
            />
            <GenderBadge level={match.genderMatch} />
            <PoolBadge source={match.slot.poolSource} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
            <span dir="ltr" className="inline-block">
              {match.slot.unitCode}
            </span>
            <span>
              {formatSlotPositionLabel(match.slot)}
              {match.slot.disciplineName ? ` · ${match.slot.disciplineName}` : ""}
            </span>
            <span>{match.slot.educationLevel ?? "—"}</span>
            <span>
              کسری:{" "}
              <strong className="text-rose-700">{hoursFa(shortage)}</strong>
            </span>
          </div>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {canAddQual && match.slot.teachingDisciplineId ? (
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={qualifying}
                onClick={onQualify}
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                ثبت صلاحیت
              </Button>
            ) : null}
            <Button
              type="button"
              variant={expanded ? "glass" : "filled"}
              size="sm"
              onClick={onToggleExpand}
            >
              {expanded ? "بستن" : "ثبت ابلاغ"}
            </Button>
          </div>
        ) : null}
      </div>

      {expanded && canEdit ? (
        <InlineAssignForm
          academicYearId={academicYearId}
          slot={match.slot}
          candidate={candidate}
          tier={match.disciplineTier}
          mode={mode}
          onSuccess={onAssignSuccess}
          onCancel={onToggleExpand}
        />
      ) : null}
    </article>
  );
}
