"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeftRight, BookmarkPlus, Check, Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import {
  DISCIPLINE_TIER_LABELS,
  GENDER_MATCH_LABELS,
  matchCandidatesForSlot,
  matchSlotsForCandidate,
  POOL_SOURCE_LABELS,
  TARGET_SOURCE_LABELS,
  type DisciplineMatchTier,
  type GenderMatchLevel,
  type OpenSlotItem,
  type PoolSource,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import {
  quickAddQualificationAction,
  quickAssignAction,
  quickTransferAction,
} from "./actions";

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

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

interface InlineAssignFormProps {
  academicYearId: string;
  slot: OpenSlotItem;
  candidate: StaffCandidateItem;
  tier: DisciplineMatchTier;
  mode: StaffingBalanceMode;
  onSuccess: () => void;
  onCancel: () => void;
}

function InlineAssignForm({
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
  const [decreeNumber, setDecreeNumber] = useState("");
  const [notes, setNotes] = useState("");
  const canQualify =
    Boolean(slot.teachingDisciplineId) &&
    (tier === "historical" || tier === "unrelated");
  const [addToQualified, setAddToQualified] = useState(canQualify);

  function handleSubmit() {
    setError("");
    startTransition(async () => {
      const res =
        actionType === "transfer" && sourceAssignmentId && selectedSource
          ? await quickTransferAction({
              sourceAssignmentId,
              sourceOrgUnitId: selectedSource.orgUnitId,
              personnelId: candidate.id,
              targetOrgUnitId: slot.orgUnitId,
              roleType: slot.roleType,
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
              onClick={() => setActionType("transfer")}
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
              onClick={() => setActionType("new")}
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
            onValueChange={setSourceAssignmentId}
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
          <span className="text-[11px] font-medium text-slate-700">
            ساعت موظف
          </span>
          <Input
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            value={obligatedHours}
            onValueChange={setObligatedHours}
            size="md"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-700">
            ساعت غیرموظف
          </span>
          <Input
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            value={nonObligatedHours}
            onValueChange={setNonObligatedHours}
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
          {pending ? "در حال ثبت…" : targetStatus === "draft" ? "ثبت پیش‌نویس" : "ثبت ابلاغ رسمی"}
        </Button>
        <Button type="button" variant="glass" size="md" onClick={onCancel}>
          انصراف
        </Button>
      </div>
    </div>
  );
}

const GENDER_FILTER_ITEMS = [
  { value: "all", label: "همه جنسیت‌ها" },
  { value: "compatible", label: "هم‌جنس و مختلط" },
  { value: "exact", label: "فقط هم‌جنس" },
];

const POOL_FILTER_ITEMS = [
  { value: "all", label: "همه منابع نیرو" },
  { value: "any_pool", label: "همه استخرها" },
  { value: "manual_pool", label: "فقط استخر دستی" },
  { value: "auto_pool", label: "فقط استخر خودکار" },
  { value: "non_pool", label: "فقط مدارس / واحدهای عادی" },
];

export interface MatchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  academicYearId: string;
  mode: StaffingBalanceMode;
  canEdit: boolean;
  slot?: OpenSlotItem | null;
  candidate?: StaffCandidateItem | null;
  allSlots: readonly OpenSlotItem[];
  allCandidates: readonly StaffCandidateItem[];
  includeAdminUnits?: boolean;
  hideServices?: boolean;
}

/** Bidirectional match popup: rank candidates for a slot or open slots for a candidate. */
export function MatchDialog({
  open,
  onOpenChange,
  academicYearId,
  mode,
  canEdit,
  slot,
  candidate,
  allSlots,
  allCandidates,
  includeAdminUnits = false,
  hideServices = false,
}: MatchDialogProps) {
  const router = useRouter();
  const [qualifyingId, setQualifyingId] = useState<string | null>(null);
  const [includeUnrelated, setIncludeUnrelated] = useState(false);
  const [tierFilter, setTierFilter] = useState<DisciplineMatchTier | "all">("all");
  const [genderFilter, setGenderFilter] = useState<"all" | "compatible" | "exact">("all");
  const [poolFilter, setPoolFilter] = useState<
    "all" | "any_pool" | "manual_pool" | "auto_pool" | "non_pool"
  >("all");
  const [includeFullLoad, setIncludeFullLoad] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const allowedTiers = useMemo<readonly DisciplineMatchTier[] | undefined>(() => {
    if (tierFilter !== "all") return [tierFilter];
    return undefined;
  }, [tierFilter]);

  const effectiveIncludeUnrelated =
    includeUnrelated || tierFilter === "unrelated";

  const candidateMatches = useMemo(() => {
    if (!slot) return [];
    const list = matchCandidatesForSlot(slot, allCandidates, {
      mode,
      allowedTiers,
      includeUnrelated: effectiveIncludeUnrelated,
      genderFilter,
      poolFilter,
      includeFullLoad,
      includeInactive,
    });
    const q = searchText.trim();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.candidate.fullName.includes(q) ||
        item.candidate.nationalCode.includes(q) ||
        (item.candidate.currentDisciplineName ?? "").includes(q)
    );
  }, [
    slot,
    allCandidates,
    mode,
    allowedTiers,
    effectiveIncludeUnrelated,
    genderFilter,
    poolFilter,
    includeFullLoad,
    includeInactive,
    searchText,
  ]);

  const slotMatches = useMemo(() => {
    if (!candidate) return [];
    const list = matchSlotsForCandidate(candidate, allSlots, {
      mode,
      allowedTiers,
      includeUnrelated: effectiveIncludeUnrelated,
      genderFilter,
      includeAdminUnits,
      hideServices,
    });
    const q = searchText.trim();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.slot.unitName.includes(q) ||
        item.slot.unitCode.includes(q) ||
        (item.slot.disciplineName ?? "").includes(q)
    );
  }, [
    candidate,
    allSlots,
    mode,
    allowedTiers,
    effectiveIncludeUnrelated,
    genderFilter,
    includeAdminUnits,
    hideServices,
    searchText,
  ]);

  async function handleQuickQualify(personnelId: string, disciplineId: string, key: string) {
    setQualifyingId(key);
    try {
      const res = await quickAddQualificationAction(personnelId, disciplineId);
      if (!res.ok) {
        toast.error(res.error ?? "خطا در افزودن صلاحیت.");
      } else {
        toast.success(res.message ?? "ثبت شد.");
        router.refresh();
      }
    } finally {
      setQualifyingId(null);
    }
  }

  const title = slot
    ? `یافتن نیرو برای ${slot.unitName}`
    : candidate
      ? `یافتن جای خالی برای ${candidate.fullName}`
      : "تطبیق";

  const description = slot
    ? `${ROLE_TYPE_LABELS[slot.roleType] ?? slot.roleType}${slot.disciplineName ? ` · ${slot.disciplineName}` : ""} · جنسیت واحد: ${slot.genderType ?? "نامشخص"} · کسری ${hoursFa(mode === "official" ? slot.officialShortageHours : slot.simulatedShortageHours)}`
    : candidate
      ? `جنسیت: ${candidate.gender ?? "نامشخص"} · آزاد ${hoursFa(mode === "official" ? candidate.availableHoursOfficial : candidate.availableHoursSimulated)}${candidate.isPoolMember ? ` · ${POOL_SOURCE_LABELS[candidate.poolSource]}` : ""}`
      : undefined;

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setExpandedKey(null);
        onOpenChange(next);
      }}
      title={title}
      description={description}
      size="xl"
    >
      <div className="space-y-3">
        <div className="glass-panel space-y-2.5 rounded-2xl p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input
              value={searchText}
              onValueChange={setSearchText}
              placeholder={slot ? "جستجوی نام یا کد ملی…" : "جستجوی مدرسه یا رشته…"}
              size="md"
              clearable={false}
            />
            <Select
              aria-label="فیلتر جنسیت"
              items={GENDER_FILTER_ITEMS}
              value={genderFilter}
              onValueChange={(v) => setGenderFilter(v as typeof genderFilter)}
              size="md"
            />
            {slot ? (
              <Select
                aria-label="فیلتر منبع نیرو"
                items={POOL_FILTER_ITEMS}
                value={poolFilter}
                onValueChange={(v) => setPoolFilter(v as typeof poolFilter)}
                size="md"
              />
            ) : (
              <div />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: "all", label: "همه مرتبط‌ها" },
                { value: "direct", label: "مستقیم" },
                { value: "qualified", label: "صلاحیت" },
                { value: "historical", label: "سابقه تدریس" },
                { value: "unrelated", label: "فقط غیرمرتبط" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setTierFilter(chip.value);
                  if (chip.value === "unrelated") setIncludeUnrelated(true);
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 transition-colors ${
                  tierFilter === chip.value
                    ? "bg-sky-700 text-white ring-sky-800/30"
                    : "bg-white/70 text-slate-600 ring-slate-200/80 hover:bg-white"
                }`}
              >
                {chip.label}
              </button>
            ))}

            <label className="ms-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={effectiveIncludeUnrelated}
                onChange={(e) => {
                  setIncludeUnrelated(e.target.checked);
                  if (!e.target.checked && tierFilter === "unrelated") {
                    setTierFilter("all");
                  }
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
              />
              نمایش غیرمرتبط‌ها
            </label>

            {slot ? (
              <>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeFullLoad}
                    onChange={(e) => setIncludeFullLoad(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  نمایش اضافه‌تدریس‌گیرها
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(e) => setIncludeInactive(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  نمایش غیرشاغل/مرخصی
                </label>
              </>
            ) : null}
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          رتبه‌بندی فقط بر اساس رشته تدریس، جنسیت، وضعیت حضور، استخر نیرو و ساعت آزاد انجام می‌شود ({numberFa.format(slot ? candidateMatches.length : slotMatches.length)} نتیجه).
        </p>

        <div className="max-h-[52vh] space-y-2 overflow-y-auto pe-1">
          {slot && candidateMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-xs text-slate-500">
              کاندیدایی با فیلترهای فعلی پیدا نشد. برای بررسی نیروهای غیرمرتبط یا تکمیل‌شده، کلید «نمایش غیرمرتبط‌ها» یا «نمایش اضافه‌تدریس‌گیرها» را روشن کنید.
            </div>
          ) : null}

          {candidate && slotMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-xs text-slate-500">
              جای خالی مرتبطی پیدا نشد. برای نمایش رشته‌های دیگر، کلید «نمایش غیرمرتبط‌ها» را روشن کنید.
            </div>
          ) : null}

          {slot
            ? candidateMatches.slice(0, 80).map((match) => {
                const key = `${slot.key}::${match.candidate.id}`;
                const expanded = expandedKey === key;
                const canAddQual =
                  canEdit &&
                  Boolean(slot.teachingDisciplineId) &&
                  (match.disciplineTier === "historical" ||
                    match.disciplineTier === "unrelated");
                return (
                  <article
                    key={key}
                    className="rounded-2xl border border-white/80 bg-white/75 p-3 shadow-sm"
                  >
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
                            <strong className="text-slate-900">
                              {hoursFa(match.freeHours)}
                            </strong>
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
                              disabled={qualifyingId === key}
                              onClick={() =>
                                handleQuickQualify(
                                  match.candidate.id,
                                  slot.teachingDisciplineId!,
                                  key
                                )
                              }
                            >
                              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              ثبت صلاحیت
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant={expanded ? "glass" : "filled"}
                            size="sm"
                            onClick={() => setExpandedKey(expanded ? null : key)}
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
                        onSuccess={() => {
                          setExpandedKey(null);
                          onOpenChange(false);
                        }}
                        onCancel={() => setExpandedKey(null)}
                      />
                    ) : null}
                  </article>
                );
              })
            : null}

          {candidate
            ? slotMatches.slice(0, 80).map((match) => {
                const key = `${match.slot.key}::${candidate.id}`;
                const expanded = expandedKey === key;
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
                  <article
                    key={key}
                    className="rounded-2xl border border-white/80 bg-white/75 p-3 shadow-sm"
                  >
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
                          <GenderBadge level={match.genderMatch} />
                          <PoolBadge source={match.slot.poolSource} />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                          <span dir="ltr" className="inline-block">
                            {match.slot.unitCode}
                          </span>
                          <span>
                            {ROLE_TYPE_LABELS[match.slot.roleType] ?? match.slot.roleType}
                            {match.slot.disciplineName ? ` · ${match.slot.disciplineName}` : ""}
                          </span>
                          <span>{match.slot.educationLevel ?? "—"}</span>
                          <span>
                            کسری:{" "}
                            <strong className="text-rose-700">
                              {hoursFa(shortage)}
                            </strong>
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
                              disabled={qualifyingId === key}
                              onClick={() =>
                                handleQuickQualify(
                                  candidate.id,
                                  match.slot.teachingDisciplineId!,
                                  key
                                )
                              }
                            >
                              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              ثبت صلاحیت
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant={expanded ? "glass" : "filled"}
                            size="sm"
                            onClick={() => setExpandedKey(expanded ? null : key)}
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
                        onSuccess={() => {
                          setExpandedKey(null);
                          onOpenChange(false);
                        }}
                        onCancel={() => setExpandedKey(null)}
                      />
                    ) : null}
                  </article>
                );
              })
            : null}
        </div>
      </div>
    </FormDialog>
  );
}
