"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import { formatSlotPositionLabel } from "@/modules/staffing/analytics";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import type { DraftAssignmentRow } from "@/modules/staffing/service";
import {
  deleteDraftAction,
  promoteDraftsAction,
  quickYearlyTargetAction,
} from "./actions";
import { CandidatesPanel } from "./components/candidates-panel";
import { DraftsPanel } from "./components/drafts-panel";
import { OpenSlotsPanel } from "./components/open-slots-panel";
import { QuickTargetDialog } from "./components/quick-target-dialog";
import { StaffingKpiStrip } from "./components/staffing-kpi-strip";
import {
  buildRoleFilterItems,
  matchesSlotRoleFilter,
  sectionPath,
  type CoverageFilter,
  type SlotPoolFilter,
  type StaffCapacityFilter,
  type StaffDisciplineFilter,
  type StaffingInitialFilters,
  type StaffingSection,
  type StaffingWorkbenchProps,
  type StaffPoolFilter,
} from "./components/workbench-shared";
import { MatchDialog } from "./match-dialog";

export type {
  StaffingInitialFilters,
  StaffingSection,
  StaffingWorkbenchProps,
};

export function StaffingWorkbench({
  section,
  initialFilters,
  data,
  years,
  educationLevels,
  genderTypes,
  disciplines,
  reductionReasons,
  hrIndexRows = [],
  canEdit,
  canExport,
}: StaffingWorkbenchProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const tab = section;
  const [mode, setMode] = useState<StaffingBalanceMode>("simulated");

  // Open slots filters
  const [slotSearch, setSlotSearch] = useState(initialFilters?.slotSearch ?? "");
  const [slotUnitType, setSlotUnitType] = useState<"school" | "all" | "admin_unit">(
    initialFilters?.slotUnitType ?? "school"
  );
  const [slotEducationLevel, setSlotEducationLevel] = useState(
    initialFilters?.slotEducationLevel ?? ""
  );
  const [slotGender, setSlotGender] = useState(initialFilters?.slotGender ?? "");
  const [slotRole, setSlotRole] = useState(initialFilters?.slotRole ?? "");
  const [slotDisciplineId, setSlotDisciplineId] = useState(
    initialFilters?.slotDisciplineId ?? ""
  );
  const [slotPoolFilter, setSlotPoolFilter] = useState<SlotPoolFilter>("all");
  const [slotCoverage, setSlotCoverage] = useState<CoverageFilter>("all");
  const [hideServices, setHideServices] = useState(false);
  const [onlyUnmatched, setOnlyUnmatched] = useState(
    Boolean(initialFilters?.onlyUnmatched)
  );
  const [slotPage, setSlotPage] = useState(1);
  const [slotPageSize, setSlotPageSize] = useState(20);

  // Candidates filters
  const [candSearch, setCandSearch] = useState(initialFilters?.candSearch ?? "");
  const [candGender, setCandGender] = useState("");
  const [candDisciplineId, setCandDisciplineId] = useState("");
  const [candDiscScope, setCandDiscScope] = useState<StaffDisciplineFilter>("any");
  const [candPoolFilter, setCandPoolFilter] = useState<StaffPoolFilter>(
    initialFilters?.candPoolFilter ?? "all"
  );
  const [candCapacity, setCandCapacity] = useState<StaffCapacityFilter>(
    initialFilters?.candCapacity ?? "available"
  );
  const [includeInactiveCand, setIncludeInactiveCand] = useState(
    Boolean(initialFilters?.includeInactiveCand)
  );
  const [candPage, setCandPage] = useState(1);
  const [candPageSize, setCandPageSize] = useState(20);

  // Drafts state
  const [draftSearch, setDraftSearch] = useState("");
  const [selectedDraftIds, setSelectedDraftIds] = useState<Record<string, boolean>>({});
  const [decreeEdits, setDecreeEdits] = useState<Record<string, string>>({});
  const [draftPage, setDraftPage] = useState(1);
  const [draftPageSize, setDraftPageSize] = useState(20);

  // Dialog states
  const [matchSlot, setMatchSlot] = useState<OpenSlotItem | null>(null);
  const [matchCandidate, setMatchCandidate] = useState<StaffCandidateItem | null>(null);
  const [editingTarget, setEditingTarget] = useState<StaffCandidateItem | null>(null);
  const [targetHoursInput, setTargetHoursInput] = useState("");
  const [targetReasonInput, setTargetReasonInput] = useState("");
  const [targetError, setTargetError] = useState("");

  const academicYearId = data.academicYear?.id ?? "";

  const filteredSlots = useMemo(() => {
    const q = normalizePersianText(slotSearch.trim());
    return data.openSlots.filter((slot) => {
      if (slotUnitType !== "all" && slot.unitType !== slotUnitType) return false;
      if (slotEducationLevel && slot.educationLevel !== slotEducationLevel) return false;
      if (slotGender && slot.genderType !== slotGender) return false;
      if (slotRole && !matchesSlotRoleFilter(slot, slotRole)) return false;
      if (slotDisciplineId && slot.teachingDisciplineId !== slotDisciplineId) return false;
      if (slotPoolFilter === "non_pool" && slot.poolSource !== "none") return false;
      if (slotPoolFilter === "manual_pool" && slot.poolSource !== "manual") return false;
      if (slotPoolFilter === "auto_pool" && slot.poolSource !== "auto") return false;
      if (
        hideServices &&
        slot.disciplineName &&
        normalizePersianText(slot.disciplineName).includes("خدمات")
      ) {
        return false;
      }
      if (onlyUnmatched && slot.matchedCandidatesCount > 0) return false;

      if (mode === "draft_only" && slot.draftAssignedHours <= 0) return false;
      if (slotCoverage === "official_short" && slot.officialShortageHours <= 0) return false;
      if (slotCoverage === "simulated_short" && slot.simulatedShortageHours <= 0) return false;
      if (
        slotCoverage === "draft_covered" &&
        !(slot.officialShortageHours > 0 && slot.simulatedShortageHours === 0)
      ) {
        return false;
      }

      if (q) {
        const hay = normalizePersianText(
          `${slot.unitName} ${slot.unitCode} ${slot.disciplineName ?? ""} ${formatSlotPositionLabel(slot)} ${ROLE_TYPE_LABELS[slot.roleType] ?? ""}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    data.openSlots,
    slotSearch,
    slotUnitType,
    slotEducationLevel,
    slotGender,
    slotRole,
    slotDisciplineId,
    slotPoolFilter,
    hideServices,
    onlyUnmatched,
    mode,
    slotCoverage,
  ]);

  const filteredCandidates = useMemo(() => {
    const q = normalizePersianText(candSearch.trim());
    return data.candidates.filter((c) => {
      if (!includeInactiveCand && !c.isActivelyWorking) return false;
      if (candGender && normalizePersianText(c.gender ?? "") !== normalizePersianText(candGender)) {
        return false;
      }
      if (candPoolFilter === "any_pool" && !c.isPoolMember) return false;
      if (candPoolFilter === "manual_pool" && c.poolSource !== "manual") return false;
      if (candPoolFilter === "auto_pool" && c.poolSource !== "auto") return false;
      if (candPoolFilter === "non_pool" && c.isPoolMember) return false;

      const free = mode === "official" ? c.availableHoursOfficial : c.availableHoursSimulated;
      if (candCapacity === "available" && free <= 0) return false;
      if (
        candCapacity === "has_draft" &&
        c.assignedDraftObligated + c.assignedDraftNonObligated <= 0
      ) {
        return false;
      }
      if (
        mode === "draft_only" &&
        c.assignedDraftObligated + c.assignedDraftNonObligated <= 0
      ) {
        return false;
      }

      if (candDisciplineId) {
        const isDirect =
          c.currentDisciplineId === candDisciplineId ||
          c.primaryDisciplineId === candDisciplineId;
        const isQual = c.qualifiedDisciplineIds.includes(candDisciplineId);
        const isHist = c.historicalDisciplineIds.includes(candDisciplineId);
        if (candDiscScope === "direct" && !isDirect) return false;
        if (candDiscScope === "qualified" && !isQual) return false;
        if (candDiscScope === "historical" && !isHist) return false;
        if (candDiscScope === "any" && !(isDirect || isQual || isHist)) return false;
      }

      if (q) {
        const hay = normalizePersianText(
          `${c.fullName} ${c.nationalCode} ${c.personnelCode ?? ""} ${c.currentDisciplineName ?? ""} ${c.primaryDisciplineName ?? ""} ${c.currentAssignments.map((a) => a.unitName).join(" ")}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    data.candidates,
    candSearch,
    candGender,
    candDisciplineId,
    candDiscScope,
    candPoolFilter,
    candCapacity,
    includeInactiveCand,
    mode,
  ]);

  const filteredDrafts = useMemo(() => {
    const q = normalizePersianText(draftSearch.trim());
    if (!q) return data.draftAssignments;
    return data.draftAssignments.filter((d) => {
      const hay = normalizePersianText(
        `${d.fullName} ${d.nationalCode} ${d.unitName} ${d.unitCode} ${d.disciplineName ?? ""}`
      );
      return hay.includes(q);
    });
  }, [data.draftAssignments, draftSearch]);

  const safeSlotPage = Math.min(
    Math.max(1, Math.ceil(filteredSlots.length / slotPageSize)),
    slotPage
  );
  const safeCandPage = Math.min(
    Math.max(1, Math.ceil(filteredCandidates.length / candPageSize)),
    candPage
  );
  const safeDraftPage = Math.min(
    Math.max(1, Math.ceil(filteredDrafts.length / draftPageSize)),
    draftPage
  );

  const pagedSlots = filteredSlots.slice(
    (safeSlotPage - 1) * slotPageSize,
    safeSlotPage * slotPageSize
  );
  const pagedCandidates = filteredCandidates.slice(
    (safeCandPage - 1) * candPageSize,
    safeCandPage * candPageSize
  );
  const pagedDrafts = filteredDrafts.slice(
    (safeDraftPage - 1) * draftPageSize,
    safeDraftPage * draftPageSize
  );

  const selectedIdsList = useMemo(
    () => data.draftAssignments.filter((d) => selectedDraftIds[d.id]).map((d) => d.id),
    [data.draftAssignments, selectedDraftIds]
  );

  function exportHref(dataset: "open_slots" | "pool_staff" | "draft_plan") {
    const params = new URLSearchParams({ dataset });
    if (academicYearId) params.set("academicYearId", academicYearId);
    if (dataset === "open_slots") {
      if (slotUnitType !== "school") params.set("includeAdminUnits", "1");
      if (hideServices) params.set("hideServices", "1");
    }
    if (dataset === "pool_staff" && candPoolFilter === "any_pool") {
      params.set("poolOnly", "1");
    }
    return `/api/staffing/export?${params.toString()}`;
  }

  function navigateSection(target: StaffingSection, extra?: Record<string, string>) {
    const params = new URLSearchParams();
    if (academicYearId) params.set("year", academicYearId);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v) params.set(k, v);
      }
    }
    const qs = params.toString();
    const path = sectionPath(target);
    router.push(qs ? `${path}?${qs}` : path);
  }

  function handleSaveTarget() {
    if (!editingTarget || !academicYearId) return;
    setTargetError("");
    startTransition(async () => {
      const res = await quickYearlyTargetAction({
        academicYearId,
        personnelId: editingTarget.id,
        obligatedHoursTarget: targetHoursInput,
        reductionReason: targetReasonInput,
      });
      if (!res.ok) {
        setTargetError(res.error ?? "خطا در ذخیره موظفی.");
        return;
      }
      toast.success(res.message ?? "ذخیره شد.");
      setEditingTarget(null);
      router.refresh();
    });
  }

  function handlePromoteSelected(ids: string[]) {
    if (ids.length === 0) return;
    startTransition(async () => {
      const payload = ids.map((id) => {
        const draft = data.draftAssignments.find((d) => d.id === id);
        return {
          id,
          decreeNumber: decreeEdits[id] ?? draft?.decreeNumber ?? undefined,
        };
      });
      const res = await promoteDraftsAction(payload);
      if (!res.ok) {
        toast.error(res.error ?? "خطا در نهایی‌سازی پیش‌نویس‌ها.");
        return;
      }
      toast.success(res.message ?? "نهایی شد.");
      setSelectedDraftIds({});
      setDecreeEdits((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
      router.refresh();
    });
  }

  function handleDeleteDraft(row: DraftAssignmentRow) {
    startTransition(async () => {
      const res = await deleteDraftAction(row.id, row.personnelId, row.orgUnitId);
      if (!res.ok) {
        toast.error(res.error ?? "خطا در حذف پیش‌نویس.");
        return;
      }
      toast.success(res.message ?? "حذف شد.");
      setSelectedDraftIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      router.refresh();
    });
  }

  const disciplineItems = useMemo(
    () => [
      { value: "", label: "همه رشته‌ها" },
      ...disciplines.map((d) => ({ value: d.id, label: d.name })),
    ],
    [disciplines]
  );
  const educationItems = useMemo(
    () => [{ value: "", label: "همه دوره‌ها" }, ...educationLevels],
    [educationLevels]
  );
  const genderItems = useMemo(
    () => [{ value: "", label: "همه جنسیت‌ها" }, ...genderTypes],
    [genderTypes]
  );
  const roleItems = useMemo(
    () => buildRoleFilterItems(data.openSlots),
    [data.openSlots]
  );

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">
            {tab === "candidates"
              ? "نیروهای آزاد و استخر"
              : tab === "drafts"
                ? "پیش‌نویس‌های ابلاغ"
                : "جای‌های خالی مدارس"}
          </h1>
          <p className="text-xs text-slate-500">
            اولویت تطبیق: رشته تدریس ← جنسیت · بدون دخالت فاصله، نوبت و سابقه
            {data.academicYear ? ` · ${data.academicYear.title}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {years.length > 0 ? (
            <div className="w-56">
              <Select
                aria-label="سال تحصیلی"
                value={academicYearId}
                onValueChange={(nextYearId) =>
                  router.push(`${sectionPath(tab)}?year=${encodeURIComponent(nextYearId)}`, {
                    scroll: false,
                  })
                }
                items={years.map((y) => ({
                  value: y.id,
                  label: y.isCurrent ? `${y.title} (جاری)` : y.title,
                }))}
                size="md"
              />
            </div>
          ) : null}

          <div
            role="group"
            aria-label="حالت محاسبه تراز"
            className="inline-flex rounded-xl border border-white/70 bg-white/60 p-0.5 shadow-sm backdrop-blur"
          >
            {(
              [
                { value: "official", label: "رسمی" },
                { value: "simulated", label: "شبیه‌سازی" },
                { value: "draft_only", label: "فقط پیش‌نویس" },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={mode === item.value}
                onClick={() => {
                  setMode(item.value);
                  setSlotPage(1);
                  setCandPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === item.value
                    ? "bg-sky-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {canExport ? (
            <a
              href={exportHref(
                tab === "drafts"
                  ? "draft_plan"
                  : tab === "candidates"
                    ? "pool_staff"
                    : "open_slots"
              )}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              خروجی اکسل
            </a>
          ) : null}
        </div>
      </header>

      <StaffingKpiStrip
        tab={tab}
        mode={mode}
        summary={data.summary}
        onlyUnmatched={onlyUnmatched}
        candPoolFilter={candPoolFilter}
        onClickSlots={() => {
          if (tab === "slots") {
            setSlotUnitType("school");
            setOnlyUnmatched(false);
            setSlotCoverage("all");
            setSlotPage(1);
          } else {
            navigateSection("slots");
          }
        }}
        onClickAvailable={() => {
          if (tab === "candidates") {
            setCandPoolFilter("all");
            setCandCapacity("available");
            setCandPage(1);
          } else {
            navigateSection("candidates", { capacity: "available" });
          }
        }}
        onClickPool={() => {
          if (tab === "candidates") {
            setCandPoolFilter("any_pool");
            setCandCapacity("all");
            setCandPage(1);
          } else {
            navigateSection("candidates", { poolFilter: "any_pool", capacity: "all" });
          }
        }}
        onClickUnmatched={() => {
          if (tab === "slots") {
            setSlotUnitType("school");
            setOnlyUnmatched(true);
            setSlotPage(1);
          } else {
            navigateSection("slots", { onlyUnmatched: "1" });
          }
        }}
        onClickDrafts={() => navigateSection("drafts")}
      />

      {tab === "slots" ? (
        <OpenSlotsPanel
          mode={mode}
          pagedSlots={pagedSlots}
          totalItems={filteredSlots.length}
          page={safeSlotPage}
          pageSize={slotPageSize}
          slotSearch={slotSearch}
          slotUnitType={slotUnitType}
          slotEducationLevel={slotEducationLevel}
          slotGender={slotGender}
          slotRole={slotRole}
          slotDisciplineId={slotDisciplineId}
          slotPoolFilter={slotPoolFilter}
          slotCoverage={slotCoverage}
          hideServices={hideServices}
          onlyUnmatched={onlyUnmatched}
          educationItems={educationItems}
          genderItems={genderItems}
          roleItems={roleItems}
          disciplineItems={disciplineItems}
          hrIndexRows={hrIndexRows}
          onFilterChange={(patch) => {
            if (patch.slotSearch !== undefined) setSlotSearch(patch.slotSearch);
            if (patch.slotUnitType !== undefined) setSlotUnitType(patch.slotUnitType);
            if (patch.slotEducationLevel !== undefined) setSlotEducationLevel(patch.slotEducationLevel);
            if (patch.slotGender !== undefined) setSlotGender(patch.slotGender);
            if (patch.slotRole !== undefined) setSlotRole(patch.slotRole);
            if (patch.slotDisciplineId !== undefined) setSlotDisciplineId(patch.slotDisciplineId);
            if (patch.slotPoolFilter !== undefined) setSlotPoolFilter(patch.slotPoolFilter);
            if (patch.slotCoverage !== undefined) setSlotCoverage(patch.slotCoverage);
            if (patch.hideServices !== undefined) setHideServices(patch.hideServices);
            if (patch.onlyUnmatched !== undefined) setOnlyUnmatched(patch.onlyUnmatched);
            setSlotPage(1);
          }}
          onPageChange={setSlotPage}
          onPageSizeChange={(size) => {
            setSlotPageSize(size);
            setSlotPage(1);
          }}
          onFindStaff={(slot) => {
            setMatchCandidate(null);
            setMatchSlot(slot);
          }}
        />
      ) : null}

      {tab === "candidates" ? (
        <CandidatesPanel
          mode={mode}
          canEdit={canEdit}
          pagedCandidates={pagedCandidates}
          totalItems={filteredCandidates.length}
          page={safeCandPage}
          pageSize={candPageSize}
          candSearch={candSearch}
          candGender={candGender}
          candDisciplineId={candDisciplineId}
          candDiscScope={candDiscScope}
          candPoolFilter={candPoolFilter}
          candCapacity={candCapacity}
          includeInactiveCand={includeInactiveCand}
          genderItems={genderItems}
          disciplineItems={disciplineItems}
          onFilterChange={(patch) => {
            if (patch.candSearch !== undefined) setCandSearch(patch.candSearch);
            if (patch.candGender !== undefined) setCandGender(patch.candGender);
            if (patch.candDisciplineId !== undefined) setCandDisciplineId(patch.candDisciplineId);
            if (patch.candDiscScope !== undefined) setCandDiscScope(patch.candDiscScope);
            if (patch.candPoolFilter !== undefined) setCandPoolFilter(patch.candPoolFilter);
            if (patch.candCapacity !== undefined) setCandCapacity(patch.candCapacity);
            if (patch.includeInactiveCand !== undefined) setIncludeInactiveCand(patch.includeInactiveCand);
            setCandPage(1);
          }}
          onPageChange={setCandPage}
          onPageSizeChange={(size) => {
            setCandPageSize(size);
            setCandPage(1);
          }}
          onEditTarget={(candidate) => {
            setEditingTarget(candidate);
            setTargetHoursInput(String(candidate.obligatedTarget));
            setTargetReasonInput("");
            setTargetError("");
          }}
          onFindSlot={(candidate) => {
            setMatchSlot(null);
            setMatchCandidate(candidate);
          }}
        />
      ) : null}

      {tab === "drafts" ? (
        <DraftsPanel
          canEdit={canEdit}
          canExport={canExport}
          pending={pending}
          draftSearch={draftSearch}
          filteredDraftsCount={filteredDrafts.length}
          pagedDrafts={pagedDrafts}
          page={safeDraftPage}
          pageSize={draftPageSize}
          selectedDraftIds={selectedDraftIds}
          selectedIdsList={selectedIdsList}
          decreeEdits={decreeEdits}
          exportHref={exportHref("draft_plan")}
          onDraftSearchChange={(value) => {
            setDraftSearch(value);
            setDraftPage(1);
          }}
          onToggleSelectAll={() => {
            const allSelected =
              filteredDrafts.length > 0 &&
              filteredDrafts.every((d) => selectedDraftIds[d.id]);
            if (allSelected) {
              setSelectedDraftIds({});
            } else {
              const next: Record<string, boolean> = {};
              for (const d of filteredDrafts) next[d.id] = true;
              setSelectedDraftIds(next);
            }
          }}
          onToggleSelectOne={(id, checked) =>
            setSelectedDraftIds((prev) => ({ ...prev, [id]: checked }))
          }
          onDecreeEditChange={(id, value) =>
            setDecreeEdits((prev) => ({ ...prev, [id]: value }))
          }
          onPromote={handlePromoteSelected}
          onDelete={handleDeleteDraft}
          onPageChange={setDraftPage}
          onPageSizeChange={(size) => {
            setDraftPageSize(size);
            setDraftPage(1);
          }}
        />
      ) : null}

      <MatchDialog
        open={Boolean(matchSlot || matchCandidate)}
        onOpenChange={(next) => {
          if (!next) {
            setMatchSlot(null);
            setMatchCandidate(null);
          }
        }}
        academicYearId={academicYearId}
        mode={mode}
        canEdit={canEdit}
        slot={matchSlot}
        candidate={matchCandidate}
        allSlots={data.openSlots}
        allCandidates={data.candidates}
        hrIndexRows={hrIndexRows}
        includeAdminUnits={slotUnitType !== "school"}
        hideServices={hideServices}
      />

      <QuickTargetDialog
        editingTarget={editingTarget}
        academicYearTitle={data.academicYear?.title ?? ""}
        hoursInput={targetHoursInput}
        reasonInput={targetReasonInput}
        error={targetError}
        pending={pending}
        reductionReasons={reductionReasons}
        onClose={() => setEditingTarget(null)}
        onHoursChange={setTargetHoursInput}
        onReasonChange={setTargetReasonInput}
        onSave={handleSaveTarget}
      />
    </main>
  );
}
