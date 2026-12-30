"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check, Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  POOL_SOURCE_LABELS,
  type DisciplineMatchTier,
  type OpenSlotItem,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import { quickAssignAction, quickTransferAction } from "../actions";

const numberFa = new Intl.NumberFormat("fa-IR");

export interface InlineAssignFormProps {
  academicYearId: string;
  slot: OpenSlotItem;
  candidate: StaffCandidateItem;
  tier: DisciplineMatchTier;
  mode: StaffingBalanceMode;
  onSuccess: () => void;
  onCancel: () => void;
}

export function InlineAssignForm({
  academicYearId,
  slot,
  candidate,
  tier,
  mode,
  onSuccess,
  onCancel,
}: InlineAssignFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const transferableSources = useMemo(
    () =>
      candidate.currentAssignments.filter(
        (a) =>
          (a.status === "active" || a.status === "draft") &&
          a.obligatedHours > 0 &&
          a.orgUnitId !== slot.orgUnitId
      ),
    [candidate.currentAssignments, slot.orgUnitId]
  );

  const defaultPoolSource = transferableSources.find(
    (a) => a.poolSource !== "none"
  );

  const [actionType, setActionType] = useState<"new" | "transfer">(
    defaultPoolSource ? "transfer" : "new"
  );
  const [sourceAssignmentId, setSourceAssignmentId] = useState(
    defaultPoolSource?.id ?? transferableSources[0]?.id ?? ""
  );
  const [targetStatus, setTargetStatus] = useState<"draft" | "active">(
    mode === "official" ? "active" : "draft"
  );

  const shortage =
    mode === "official"
      ? slot.officialShortageHours
      : slot.simulatedShortageHours;
  const freeHours =
    mode === "official"
      ? candidate.availableHoursOfficial
      : candidate.availableHoursSimulated;
  const selectedSource = transferableSources.find(
    (a) => a.id === sourceAssignmentId
  );
  const maxSuggestedObligated =
    actionType === "transfer" && selectedSource
      ? Math.min(shortage, selectedSource.obligatedHours)
      : Math.min(shortage, Math.max(0, freeHours));

  const [obligatedHours, setObligatedHours] = useState(
    String(maxSuggestedObligated > 0 ? maxSuggestedObligated : 0)
  );
  const [nonObligatedHours, setNonObligatedHours] = useState(
    maxSuggestedObligated <= 0 && shortage > 0 ? String(shortage) : "0"
  );
  const [hoursTouched, setHoursTouched] = useState(false);

  function suggestHours(nextType: "new" | "transfer", nextSourceId: string) {
    if (hoursTouched) return;
    const nextSource = transferableSources.find((a) => a.id === nextSourceId);
    const suggested =
      nextType === "transfer" && nextSource
        ? Math.min(shortage, nextSource.obligatedHours)
        : Math.min(shortage, Math.max(0, freeHours));
    setObligatedHours(String(suggested > 0 ? suggested : 0));
    setNonObligatedHours(suggested <= 0 && shortage > 0 ? String(shortage) : "0");
  }
  const [decreeNumber, setDecreeNumber] = useState("");
  const [notes, setNotes] = useState("");
  const canQualify =
    Boolean(slot.teachingDisciplineId) &&
    (tier === "historical" || tier === "unrelated");
  const [addToQualified, setAddToQualified] = useState(canQualify);

  function handleSubmit() {
    setError("");
    const positionId =
      slot.positionIds && slot.positionIds.length === 1
        ? slot.positionIds[0]
        : null;
    startTransition(async () => {
      const res =
        actionType === "transfer" && sourceAssignmentId && selectedSource
          ? await quickTransferAction({
              sourceAssignmentId,
              sourceOrgUnitId: selectedSource.orgUnitId,
              personnelId: candidate.id,
              targetOrgUnitId: slot.orgUnitId,
              roleType: slot.roleType,
              positionId,
              teachingDisciplineId: slot.teachingDisciplineId,
              obligatedHours,
              nonObligatedHours,
              targetStatus,
              decreeNumber,
              notes,
              addToQualified: canQualify ? addToQualified : false,
            })
          : await quickAssignAction({
              academicYearId,
              personnelId: candidate.id,
              orgUnitId: slot.orgUnitId,
              roleType: slot.roleType,
              positionId,
              teachingDisciplineId: slot.teachingDisciplineId,
              obligatedHours,
              nonObligatedHours,
              status: targetStatus,
              decreeNumber,
              notes,
              addToQualified: canQualify ? addToQualified : false,
            });

      if (!res.ok) {
        setError(res.error ?? "خطا در ثبت ابلاغ.");
        return;
      }
      toast.success(res.message ?? "ثبت شد.");
      router.refresh();
      onSuccess();
    });
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-sky-200/80 bg-sky-50/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-white/80 p-0.5 ring-1 ring-slate-200/80">
          <button
            type="button"
            onClick={() => setTargetStatus("draft")}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              targetStatus === "draft"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            پیش‌نویس
          </button>
          <button
            type="button"
            onClick={() => setTargetStatus("active")}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              targetStatus === "active"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            ابلاغ رسمی
          </button>
        </div>

        {transferableSources.length > 0 ? (
          <div className="inline-flex rounded-xl bg-white/80 p-0.5 ring-1 ring-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setActionType("transfer");
                suggestHours("transfer", sourceAssignmentId);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                actionType === "transfer"
                  ? "bg-violet-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
              انتقال از مبدأ
            </button>
            <button
              type="button"
              onClick={() => {
                setActionType("new");
                suggestHours("new", sourceAssignmentId);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                actionType === "new"
                  ? "bg-sky-700 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              ابلاغ جدید
            </button>
          </div>
        ) : null}
      </div>

      {actionType === "transfer" && transferableSources.length > 0 ? (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-700">
            ابلاغ مبدأ برای کسر/انتقال ساعت
          </span>
          <Select
            aria-label="ابلاغ مبدأ"
            value={sourceAssignmentId}
            onValueChange={(nextId) => {
              setSourceAssignmentId(nextId);
              suggestHours(actionType, nextId);
            }}
            items={transferableSources.map((a) => ({
              value: a.id,
              label: `${a.unitName} (${a.poolSource !== "none" ? POOL_SOURCE_LABELS[a.poolSource] + " · " : ""}${numberFa.format(a.obligatedHours)} ساعت موظف)`,
            }))}
            size="md"
          />
        </label>
      ) : null}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-700">ساعت موظف</span>
          <Input
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            value={obligatedHours}
            onValueChange={(val) => {
              setHoursTouched(true);
              setObligatedHours(val);
            }}
            size="md"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-700">ساعت غیرموظف</span>
          <Input
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            value={nonObligatedHours}
            onValueChange={(val) => {
              setHoursTouched(true);
              setNonObligatedHours(val);
            }}
            size="md"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-700">
            شماره ابلاغ (اختیاری)
          </span>
          <Input
            dir="ltr"
            value={decreeNumber}
            onValueChange={setDecreeNumber}
            placeholder="مثلاً 1405-001"
            size="md"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-slate-700">
          یادداشت (اختیاری)
        </span>
        <Input
          value={notes}
          onValueChange={setNotes}
          placeholder="مثلاً جایابی موقت تا صدور ابلاغ وزارت"
          size="md"
        />
      </label>

      {canQualify ? (
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={addToQualified}
            onChange={(e) => setAddToQualified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-700"
          />
          افزودن «{slot.disciplineName}» به صلاحیت‌های رسمی معلم
        </label>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="filled"
          size="md"
          disabled={pending}
          onClick={handleSubmit}
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {pending
            ? "در حال ثبت…"
            : targetStatus === "draft"
              ? "ثبت پیش‌نویس"
              : "ثبت ابلاغ رسمی"}
        </Button>
        <Button type="button" variant="glass" size="md" onClick={onCancel}>
          انصراف
        </Button>
      </div>
    </div>
  );
}
