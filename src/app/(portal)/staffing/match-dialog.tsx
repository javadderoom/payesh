"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "glisse";
import {
  GenderBadge,
  PoolBadge,
  TierBadge,
} from "@/components/staffing/match-badges";
import { FormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import type { HrIndexRow } from "@/modules/hr-indexes/shared";
import { matchSlotToHrIndex } from "@/modules/staffing/hr-index-mapping";
import {
  matchCandidatesForSlot,
  matchSlotsForCandidate,
  POOL_SOURCE_LABELS,
  type DisciplineMatchTier,
  type OpenSlotItem,
  type StaffCandidateItem,
  type StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import { quickAddQualificationAction } from "./actions";
import {
  CandidateMatchCard,
  SlotMatchCard,
} from "./components/match-result-cards";

export { GenderBadge, PoolBadge, TierBadge };

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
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
  hrIndexRows?: readonly HrIndexRow[];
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
  hrIndexRows = [],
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

  const targetKey = slot ? `slot:${slot.key}` : candidate ? `cand:${candidate.id}` : "none";
  useEffect(() => {
    setIncludeUnrelated(false);
    setTierFilter("all");
    setGenderFilter("all");
    setPoolFilter("all");
    setIncludeFullLoad(false);
    setIncludeInactive(false);
    setSearchText("");
    setExpandedKey(null);
  }, [targetKey, open]);

  const allowedTiers = useMemo<readonly DisciplineMatchTier[] | undefined>(() => {
    if (tierFilter !== "all") return [tierFilter];
    return undefined;
  }, [tierFilter]);

  const effectiveIncludeUnrelated = includeUnrelated || tierFilter === "unrelated";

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
    const q = normalizePersianText(searchText.trim()).toLowerCase();
    if (!q) return list;
    return list.filter((item) =>
      normalizePersianText(
        `${item.candidate.fullName} ${item.candidate.nationalCode} ${item.candidate.currentDisciplineName ?? ""}`
      )
        .toLowerCase()
        .includes(q)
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
    const q = normalizePersianText(searchText.trim()).toLowerCase();
    if (!q) return list;
    return list.filter((item) =>
      normalizePersianText(
        `${item.slot.unitName} ${item.slot.unitCode} ${item.slot.disciplineName ?? ""}`
      )
        .toLowerCase()
        .includes(q)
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

  async function handleQuickQualify(
    personnelId: string,
    disciplineId: string,
    key: string
  ) {
    setQualifyingId(key);
    try {
      const res = await quickAddQualificationAction(personnelId, disciplineId);
      if (!res.ok) {
        toast.error(res.error ?? "خطا در افزودن صلاحیت.");
      } else {
        toast.success(res.message ?? "ثبت شد.");
        router.refresh();
      }
    } catch {
      toast.error("خطای شبکه در ثبت صلاحیت.");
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

  const slotQuotaWarning = useMemo(() => {
    if (!slot || hrIndexRows.length === 0) return null;
    const match = matchSlotToHrIndex(slot, hrIndexRows);
    return match?.isExhausted ? match : null;
  }, [slot, hrIndexRows]);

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

        {slotQuotaWarning ? (
          <div
            role="note"
            className="rounded-xl border border-amber-200/90 bg-amber-50/90 px-3 py-2 text-[11px] leading-5 text-amber-900"
          >
            هشدار سقف شاخص: سهمیه‌ی{" "}
            <strong>{slotQuotaWarning.index.title}</strong> در سقف مجوز{" "}
            {numberFa.format(slotQuotaWarning.ratio)}٪ (
            {numberFa.format(slotQuotaWarning.effectiveAllocated)} از{" "}
            {numberFa.format(slotQuotaWarning.index.allocatedValue)}){" "}
            {slotQuotaWarning.effectiveRemaining < 0
              ? `فراتر از مجوز است (مصرف: ${numberFa.format(slotQuotaWarning.index.usedValue)}).`
              : "تکمیل شده است."}{" "}
            ثبت ابلاغ مسدود نمی‌شود (فقط جهت اطلاع).
          </div>
        ) : null}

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
                return (
                  <CandidateMatchCard
                    key={key}
                    match={match}
                    slot={slot}
                    academicYearId={academicYearId}
                    mode={mode}
                    canEdit={canEdit}
                    expanded={expandedKey === key}
                    qualifying={qualifyingId === key}
                    onToggleExpand={() =>
                      setExpandedKey(expandedKey === key ? null : key)
                    }
                    onQualify={() =>
                      handleQuickQualify(
                        match.candidate.id,
                        slot.teachingDisciplineId!,
                        key
                      )
                    }
                    onAssignSuccess={() => {
                      setExpandedKey(null);
                      onOpenChange(false);
                    }}
                  />
                );
              })
            : null}

          {candidate
            ? slotMatches.slice(0, 80).map((match) => {
                const key = `${match.slot.key}::${candidate.id}`;
                return (
                  <SlotMatchCard
                    key={key}
                    match={match}
                    candidate={candidate}
                    academicYearId={academicYearId}
                    mode={mode}
                    canEdit={canEdit}
                    expanded={expandedKey === key}
                    qualifying={qualifyingId === key}
                    onToggleExpand={() =>
                      setExpandedKey(expandedKey === key ? null : key)
                    }
                    onQualify={() =>
                      handleQuickQualify(
                        candidate.id,
                        match.slot.teachingDisciplineId!,
                        key
                      )
                    }
                    onAssignSuccess={() => {
                      setExpandedKey(null);
                      onOpenChange(false);
                    }}
                  />
                );
              })
            : null}
        </div>
      </div>
    </FormDialog>
  );
}
