"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Layers,
  Trash2,
  Users,
} from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { ClientPagination } from "@/components/ui/pagination-controls";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";
import type {
  OpenSlotItem,
  StaffCandidateItem,
  StaffingBalanceMode,
} from "@/modules/staffing/matcher";
import type {
  DraftAssignmentRow,
  StaffingWorkbenchData,
} from "@/modules/staffing/service";
import {
  deleteDraftAction,
  promoteDraftsAction,
  quickYearlyTargetAction,
} from "./actions";
import { MatchDialog, PoolBadge } from "./match-dialog";
import { StaffingAnalysisTab } from "./staffing-analysis-tab";

const numberFa = new Intl.NumberFormat("fa-IR");

function hoursFa(val: number): string {
  return `${numberFa.format(val)} ساعت`;
}

type WorkbenchTab = "slots" | "candidates" | "drafts" | "analysis";
type CoverageFilter = "all" | "official_short" | "simulated_short" | "draft_covered";
type SlotPoolFilter = "all" | "non_pool" | "manual_pool" | "auto_pool";
type StaffPoolFilter = "all" | "any_pool" | "manual_pool" | "auto_pool" | "non_pool";
type StaffDisciplineFilter = "any" | "direct" | "qualified" | "historical";
type StaffCapacityFilter = "available" | "all" | "has_draft";

export interface StaffingWorkbenchProps {
  data: StaffingWorkbenchData;
  years: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
  educationLevels: readonly { value: string; label: string }[];
  genderTypes: readonly { value: string; label: string }[];
  disciplines: readonly { id: string; name: string }[];
  reductionReasons: readonly { value: string; label: string }[];
  canEdit: boolean;
  canExport: boolean;
  initialTab?: WorkbenchTab;
}

const COVERAGE_ITEMS = [
  { value: "all", label: "همه وضعیت‌ها" },
  { value: "official_short", label: "دارای کسری رسمی" },
  { value: "simulated_short", label: "کسری پس از پیش‌نویس" },
  { value: "draft_covered", label: "تکمیل‌شده با پیش‌نویس" },
];

const SLOT_POOL_ITEMS = [
  { value: "all", label: "همه واحدها" },
  { value: "non_pool", label: "بدون استخر نیرو" },
  { value: "manual_pool", label: "فقط استخر دستی" },
  { value: "auto_pool", label: "فقط استخر خودکار" },
];

const STAFF_POOL_ITEMS = [
  { value: "all", label: "همه نیروها" },
  { value: "any_pool", label: "همه استخرها" },
  { value: "manual_pool", label: "استخر دستی" },
  { value: "auto_pool", label: "استخر خودکار" },
  { value: "non_pool", label: "غیراستخر (مدارس/عادی)" },
];

const STAFF_DISC_SCOPE_ITEMS = [
  { value: "any", label: "فعلی / صلاحیت / سابقه" },
  { value: "direct", label: "فقط رشته فعلی یا اصلی" },
  { value: "qualified", label: "فقط صلاحیت ثبت‌شده" },
  { value: "historical", label: "فقط سابقه تدریس قبلی" },
];

const STAFF_CAPACITY_ITEMS = [
  { value: "available", label: "دارای ساعت آزاد" },
  { value: "all", label: "شامل تکمیل‌شده‌ها (اضافه‌تدریس)" },
  { value: "has_draft", label: "دارای پیش‌نویس" },
];

const UNIT_TYPE_FILTER_ITEMS = [
  { value: "school", label: "فقط مدارس" },
  { value: "all", label: "مدارس + واحدهای اداری" },
  { value: "admin_unit", label: "فقط واحدهای اداری" },
];

export function StaffingWorkbench({
  data,
  years,
  educationLevels,
  genderTypes,
  disciplines,
  reductionReasons,
  canEdit,
  canExport,
  initialTab = "slots",
}: StaffingWorkbenchProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [tab, setTab] = useState<WorkbenchTab>(initialTab);
  const [mode, setMode] = useState<StaffingBalanceMode>("simulated");

  // Open slots filters
  const [slotSearch, setSlotSearch] = useState("");
  const [slotUnitType, setSlotUnitType] = useState<"school" | "all" | "admin_unit">("school");
  const [slotEducationLevel, setSlotEducationLevel] = useState("");
  const [slotGender, setSlotGender] = useState("");
  const [slotRole, setSlotRole] = useState("");
  const [slotDisciplineId, setSlotDisciplineId] = useState("");
  const [slotPoolFilter, setSlotPoolFilter] = useState<SlotPoolFilter>("all");
  const [slotCoverage, setSlotCoverage] = useState<CoverageFilter>("all");
  const [hideServices, setHideServices] = useState(false);
  const [onlyUnmatched, setOnlyUnmatched] = useState(false);
  const [slotPage, setSlotPage] = useState(1);
  const [slotPageSize, setSlotPageSize] = useState(20);

  // Candidates filters
  const [candSearch, setCandSearch] = useState("");
  const [candGender, setCandGender] = useState("");
  const [candDisciplineId, setCandDisciplineId] = useState("");
  const [candDiscScope, setCandDiscScope] = useState<StaffDisciplineFilter>("any");
  const [candPoolFilter, setCandPoolFilter] = useState<StaffPoolFilter>("all");
  const [candCapacity, setCandCapacity] = useState<StaffCapacityFilter>("available");
  const [includeInactiveCand, setIncludeInactiveCand] = useState(false);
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
      if (slotRole && slot.roleType !== slotRole) return false;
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
          `${slot.unitName} ${slot.unitCode} ${slot.disciplineName ?? ""} ${ROLE_TYPE_LABELS[slot.roleType] ?? ""}`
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
      if (candCapacity === "has_draft" && c.assignedDraftObligated + c.assignedDraftNonObligated <= 0) {
        return false;
      }
      if (mode === "draft_only" && c.assignedDraftObligated + c.assignedDraftNonObligated <= 0) {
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

  const pagedSlots = filteredSlots.slice(
    (slotPage - 1) * slotPageSize,
    slotPage * slotPageSize
  );
  const pagedCandidates = filteredCandidates.slice(
    (candPage - 1) * candPageSize,
    candPage * candPageSize
  );
  const pagedDrafts = filteredDrafts.slice(
    (draftPage - 1) * draftPageSize,
    draftPage * draftPageSize
  );

  const selectedIdsList = data.draftAssignments
    .filter((d) => selectedDraftIds[d.id])
    .map((d) => d.id);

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

  function handleYearChange(nextYearId: string) {
    router.push(`/staffing?year=${encodeURIComponent(nextYearId)}&tab=${tab}`);
  }

  function openTargetEditor(candidate: StaffCandidateItem) {
    setEditingTarget(candidate);
    setTargetHoursInput(String(candidate.obligatedTarget));
    setTargetReasonInput("");
    setTargetError("");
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

  const slotColumns: DataColumn<OpenSlotItem>[] = [
    {
      key: "unit",
      header: "واحد سازمانی",
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/org-units/${row.orgUnitId}`}
              className="font-medium text-sky-800 hover:underline"
            >
              {row.unitName}
            </Link>
            <PoolBadge source={row.poolSource} />
          </div>
          <p className="flex items-center gap-2 text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.unitCode}
            </span>
            {row.educationLevel ? <span>{row.educationLevel}</span> : null}
            {row.genderType ? <span>{row.genderType}</span> : null}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "نقش / رشته",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-slate-800">{row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}</p>
          {row.disciplineName ? (
            <p className="text-[11px] text-slate-500">
              {ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "required",
      header: "نیاز",
      render: (row) => (
        <span className="whitespace-nowrap">{hoursFa(row.requiredHours)}</span>
      ),
    },
    {
      key: "assigned",
      header: "ابلاغی",
      render: (row) => (
        <div className="space-y-0.5 whitespace-nowrap">
          <p className="text-slate-800">{hoursFa(row.activeAssignedHours)}</p>
          {row.draftAssignedHours > 0 ? (
            <p className="text-[11px] font-medium text-indigo-700">
              + {numberFa.format(row.draftAssignedHours)} پیش‌نویس
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "shortage",
      header: mode === "official" ? "کسری رسمی" : "کسری شبیه‌سازی",
      render: (row) => {
        const val =
          mode === "official"
            ? row.officialShortageHours
            : row.simulatedShortageHours;
        return val > 0 ? (
          <span className="inline-flex whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/70">
            {hoursFa(val)}
          </span>
        ) : (
          <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/70">
            تکمیل با پیش‌نویس
          </span>
        );
      },
    },
    {
      key: "matches",
      header: "کاندیدای مرتبط",
      render: (row) =>
        row.matchedCandidatesCount > 0 ? (
          <span className="whitespace-nowrap text-xs font-medium text-slate-700">
            {numberFa.format(row.matchedCandidatesCount)} نفر
            {row.directOrQualifiedCount > 0 ? (
              <span className="ms-1 text-[11px] text-emerald-700">
                ({numberFa.format(row.directOrQualifiedCount)} اصلی/صلاحیت)
              </span>
            ) : null}
          </span>
        ) : (
          <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/70">
            بدون هم‌رشته
          </span>
        ),
    },
    {
      key: "actions",
      header: "اقدام",
      render: (row) => (
        <Button
          type="button"
          variant="filled"
          size="sm"
          className="whitespace-nowrap"
          onClick={() => {
            setMatchCandidate(null);
            setMatchSlot(row);
          }}
        >
          یافتن نیرو
        </Button>
      ),
    },
  ];

  const candidateColumns: DataColumn<StaffCandidateItem>[] = [
    {
      key: "name",
      header: "نام و مشخصات",
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/personnel/${row.id}`}
              className="font-medium text-sky-800 hover:underline"
            >
              {row.fullName}
            </Link>
            <PoolBadge source={row.poolSource} />
            {!row.isActivelyWorking ? (
              <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700">
                {row.currentStatus ?? row.employmentStatus}
              </span>
            ) : null}
          </div>
          <p className="flex items-center gap-2 text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.nationalCode}
            </span>
            {row.gender ? <span>{row.gender}</span> : null}
          </p>
        </div>
      ),
    },
    {
      key: "disciplines",
      header: "رشته‌ها",
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="text-slate-800">
            {row.currentDisciplineName ?? row.primaryDisciplineName ?? "—"}
          </p>
          {row.qualifiedDisciplineNames.length > 0 ? (
            <p className="text-[11px] text-sky-700">
              صلاحیت: {row.qualifiedDisciplineNames.slice(0, 3).join("، ")}
              {row.qualifiedDisciplineNames.length > 3 ? "…" : ""}
            </p>
          ) : null}
          {row.historicalDisciplineNames.length > 0 ? (
            <p className="text-[11px] text-amber-700">
              سابقه: {row.historicalDisciplineNames.slice(0, 2).join("، ")}
              {row.historicalDisciplineNames.length > 2 ? "…" : ""}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "target",
      header: "موظفی مبنا",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-800">
            {hoursFa(row.obligatedTarget)}
          </span>
          {row.isTargetEstimated ? (
            <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/70">
              برآورد ۲۴
            </span>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              onClick={() => openTargetEditor(row)}
              title="ویرایش سریع موظفی سالانه"
              className="inline-flex rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ),
    },
    {
      key: "current",
      header: "وضعیت فعلی",
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="text-slate-700">
            رسمی: {hoursFa(row.assignedActiveObligated)}
            {row.poolActiveObligated > 0 ? (
              <span className="ms-1 text-[11px] text-violet-700">
                ({numberFa.format(row.poolActiveObligated)} استخر)
              </span>
            ) : null}
          </p>
          {row.assignedDraftObligated + row.assignedDraftNonObligated > 0 ? (
            <p className="text-[11px] font-medium text-indigo-700">
              پیش‌نویس: {hoursFa(row.assignedDraftObligated + row.assignedDraftNonObligated)}
            </p>
          ) : null}
          {row.currentAssignments.length > 0 ? (
            <p className="max-w-60 truncate text-[11px] text-slate-500">
              {row.currentAssignments.map((a) => a.unitName).join("، ")}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "free",
      header: mode === "official" ? "آزاد رسمی" : "آزاد شبیه‌سازی",
      render: (row) => {
        const free =
          mode === "official"
            ? row.availableHoursOfficial
            : row.availableHoursSimulated;
        return free > 0 ? (
          <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
            {hoursFa(free)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">تکمیل</span>
        );
      },
    },
    {
      key: "slots",
      header: "جای خالی مرتبط",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {numberFa.format(row.matchedSlotsCount)} ردیف
        </span>
      ),
    },
    {
      key: "actions",
      header: "اقدام",
      render: (row) => (
        <Button
          type="button"
          variant="filled"
          size="sm"
          onClick={() => {
            setMatchSlot(null);
            setMatchCandidate(row);
          }}
        >
          یافتن مدرسه
        </Button>
      ),
    },
  ];

  const draftColumns: DataColumn<DraftAssignmentRow>[] = [
    ...(canEdit
      ? [
          {
            key: "select",
            header: "انتخاب",
            render: (row: DraftAssignmentRow) => (
              <input
                type="checkbox"
                aria-label={`انتخاب ${row.fullName} در ${row.unitName}`}
                checked={Boolean(selectedDraftIds[row.id])}
                onChange={(e) =>
                  setSelectedDraftIds((prev) => ({
                    ...prev,
                    [row.id]: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            ),
          },
        ]
      : []),
    {
      key: "unit",
      header: "واحد مقصد",
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/org-units/${row.orgUnitId}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {row.unitName}
          </Link>
          <p className="text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.unitCode}
            </span>
            {row.unitGenderType ? ` · ${row.unitGenderType}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "person",
      header: "پرسنل",
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/personnel/${row.personnelId}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {row.fullName}
          </Link>
          <p dir="ltr" className="w-fit text-[11px] text-slate-500">
            {row.nationalCode}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "نقش / رشته",
      render: (row) => (
        <span>
          {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
        </span>
      ),
    },
    {
      key: "hours",
      header: "ساعات",
      render: (row) => (
        <span className="text-xs text-slate-700">
          موظف {numberFa.format(row.obligatedHours)} · غیرموظف{" "}
          {numberFa.format(row.nonObligatedHours)}
        </span>
      ),
    },
    {
      key: "decree",
      header: "شماره ابلاغ",
      render: (row) =>
        canEdit ? (
          <Input
            dir="ltr"
            aria-label={`شماره ابلاغ ${row.fullName}`}
            value={decreeEdits[row.id] ?? row.decreeNumber ?? ""}
            onValueChange={(value) =>
              setDecreeEdits((prev) => ({ ...prev, [row.id]: value }))
            }
            placeholder="اختیاری"
            size="sm"
            className="w-32"
          />
        ) : (
          <span dir="ltr" className="inline-block text-xs text-slate-600">
            {row.decreeNumber ?? "—"}
          </span>
        ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "اقدام",
            render: (row: DraftAssignmentRow) => (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="filled"
                  size="sm"
                  disabled={pending}
                  onClick={() => handlePromoteSelected([row.id])}
                >
                  نهایی‌سازی
                </Button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => handleDeleteDraft(row)}
                  title="حذف پیش‌نویس"
                  aria-label={`حذف پیش‌نویس ${row.fullName}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const disciplineItems = [
    { value: "", label: "همه رشته‌ها" },
    ...disciplines.map((d) => ({ value: d.id, label: d.name })),
  ];
  const educationItems = [
    { value: "", label: "همه دوره‌ها" },
    ...educationLevels,
  ];
  const genderItems = [
    { value: "", label: "همه جنسیت‌ها" },
    ...genderTypes,
  ];
  const roleItems = [
    { value: "", label: "همه نقش‌ها" },
    ...ROLE_TYPES.map((r) => ({ value: r, label: ROLE_TYPE_LABELS[r] ?? r })),
  ];

  const { summary } = data;
  const displayedShortage =
    mode === "official"
      ? summary.schoolOfficialShortageHours
      : summary.schoolSimulatedShortageHours;

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">
            میز کار جایابی و ابلاغ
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
                onValueChange={handleYearChange}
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
            <div className="flex flex-wrap items-center gap-1.5">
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
            </div>
          ) : null}
        </div>
      </header>

      {/* KPI Strip */}
      <section aria-label="خلاصه جایابی" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setTab("slots");
            setSlotUnitType("school");
            setOnlyUnmatched(false);
            setSlotCoverage("all");
          }}
          className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
            tab === "slots" && !onlyUnmatched ? "ring-2 ring-sky-500/40" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{mode === "official" ? "کسری رسمی مدارس" : "کسری پس از پیش‌نویس"}</span>
            <Layers className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            {hoursFa(displayedShortage)}
          </p>
          <p className="text-[11px] text-slate-500">
            {numberFa.format(summary.schoolOpenSlotCount)} ردیف باز
            {summary.schoolDraftCoveredCount > 0
              ? ` · ${numberFa.format(summary.schoolDraftCoveredCount)} تکمیل با پیش‌نویس`
              : ""}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("candidates");
            setCandPoolFilter("all");
            setCandCapacity("available");
          }}
          className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
            tab === "candidates" && candPoolFilter === "all" ? "ring-2 ring-sky-500/40" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>نیروهای دارای ساعت آزاد</span>
            <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            {numberFa.format(summary.availableStaffCount)} نفر
          </p>
          <p className="text-[11px] text-slate-500">
            {hoursFa(
              mode === "official"
                ? summary.availableOfficialHours
                : summary.availableSimulatedHours
            )}{" "}
            آزاد
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("candidates");
            setCandPoolFilter("any_pool");
            setCandCapacity("all");
          }}
          className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
            tab === "candidates" && candPoolFilter === "any_pool" ? "ring-2 ring-violet-500/40" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>استخر نیرو</span>
            <ArrowLeftRight className="h-4 w-4 text-violet-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            {numberFa.format(summary.poolStaffCount)} نفر
          </p>
          <p className="text-[11px] text-slate-500">
            دستی: {numberFa.format(summary.manualPoolStaffCount)} · خودکار:{" "}
            {numberFa.format(summary.autoPoolStaffCount)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("slots");
            setSlotUnitType("school");
            setOnlyUnmatched(true);
            setSlotPage(1);
          }}
          className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md ${
            tab === "slots" && onlyUnmatched ? "ring-2 ring-amber-500/50" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>بدون کاندیدای هم‌رشته</span>
            <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            {numberFa.format(summary.unmatchedSchoolSlotCount)} ردیف
          </p>
          <p className="text-[11px] text-slate-500">نیازمند بررسی غیرمرتبط</p>
        </button>

        <button
          type="button"
          onClick={() => setTab("drafts")}
          className={`glass-panel rounded-2xl p-3.5 text-start transition-all hover:shadow-md col-span-2 lg:col-span-1 ${
            tab === "drafts" ? "ring-2 ring-indigo-500/50" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>پیش‌نویس‌های آماده</span>
            <ClipboardCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            {numberFa.format(summary.draftCount)} ردیف
          </p>
          <p className="text-[11px] text-slate-500">
            {hoursFa(summary.draftHoursTotal)}
          </p>
        </button>
      </section>

      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="بخش‌های جایابی"
        className="flex flex-wrap items-center gap-2 border-b border-white/60 pb-2"
      >
        {(
          [
            { id: "slots", label: `جای‌های خالی (${numberFa.format(filteredSlots.length)})` },
            { id: "candidates", label: `نیروهای آزاد و استخر (${numberFa.format(filteredCandidates.length)})` },
            { id: "drafts", label: `پیش‌نویس‌ها (${numberFa.format(data.draftAssignments.length)})` },
            { id: "analysis", label: "تحلیل و دسته‌بندی" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? "bg-sky-700 text-white shadow-sm"
                : "bg-white/60 text-slate-700 ring-1 ring-white/70 hover:bg-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Open Slots */}
      {tab === "slots" ? (
        <section aria-label="جای‌های خالی مدارس" className="space-y-3">
          <div className="glass-panel space-y-2.5 rounded-2xl p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                value={slotSearch}
                onValueChange={(value) => {
                  setSlotSearch(value);
                  setSlotPage(1);
                }}
                placeholder="جستجوی مدرسه، کد یا رشته…"
                size="md"
                clearable={false}
              />
              <Select
                aria-label="نوع واحد"
                items={UNIT_TYPE_FILTER_ITEMS}
                value={slotUnitType}
                onValueChange={(v) => {
                  setSlotUnitType(v as typeof slotUnitType);
                  setSlotPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="دوره تحصیلی"
                items={educationItems}
                value={slotEducationLevel}
                onValueChange={(v) => {
                  setSlotEducationLevel(v);
                  setSlotPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="جنسیت واحد"
                items={genderItems}
                value={slotGender}
                onValueChange={(v) => {
                  setSlotGender(v);
                  setSlotPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="نقش"
                items={roleItems}
                value={slotRole}
                onValueChange={(v) => {
                  setSlotRole(v);
                  setSlotPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="رشته تدریس"
                items={disciplineItems}
                value={slotDisciplineId}
                onValueChange={(v) => {
                  setSlotDisciplineId(v);
                  setSlotPage(1);
                }}
                searchable
                searchPlaceholder="جستجوی رشته…"
                size="md"
              />
              <Select
                aria-label="وضعیت استخر واحد"
                items={SLOT_POOL_ITEMS}
                value={slotPoolFilter}
                onValueChange={(v) => {
                  setSlotPoolFilter(v as SlotPoolFilter);
                  setSlotPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="وضعیت پوشش"
                items={COVERAGE_ITEMS}
                value={slotCoverage}
                onValueChange={(v) => {
                  setSlotCoverage(v as CoverageFilter);
                  setSlotPage(1);
                }}
                size="md"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={hideServices}
                  onChange={(e) => {
                    setHideServices(e.target.checked);
                    setSlotPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                پنهان‌کردن خدمات
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={onlyUnmatched}
                  onChange={(e) => {
                    setOnlyUnmatched(e.target.checked);
                    setSlotPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-amber-600"
                />
                فقط بدون کاندیدای هم‌رشته
              </label>
            </div>
          </div>

          <ResponsiveDataView
            columns={slotColumns}
            rows={pagedSlots}
            cardListLabel="جای‌های خالی"
            getRowKey={(row) => row.key}
            emptyState="جای خالی مطابق فیلترها پیدا نشد."
            renderCard={(row) => (
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/org-units/${row.orgUnitId}`}
                      className="font-semibold text-sky-800 hover:underline"
                    >
                      {row.unitName}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType]} ·{" "}
                      {row.genderType ?? "نامشخص"}
                    </p>
                  </div>
                  <PoolBadge source={row.poolSource} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-rose-700">
                    کسری:{" "}
                    {hoursFa(
                      mode === "official"
                        ? row.officialShortageHours
                        : row.simulatedShortageHours
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="filled"
                    size="sm"
                    onClick={() => {
                      setMatchCandidate(null);
                      setMatchSlot(row);
                    }}
                  >
                    یافتن نیرو
                  </Button>
                </div>
              </article>
            )}
          />

          <ClientPagination
            page={slotPage}
            totalItems={filteredSlots.length}
            pageSize={slotPageSize}
            onPageChange={setSlotPage}
            onPageSizeChange={(size) => {
              setSlotPageSize(size);
              setSlotPage(1);
            }}
          />
        </section>
      ) : null}

      {/* Tab 2: Available & Pool Staff */}
      {tab === "candidates" ? (
        <section aria-label="نیروهای آزاد و استخر" className="space-y-3">
          <div className="glass-panel space-y-2.5 rounded-2xl p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                value={candSearch}
                onValueChange={(value) => {
                  setCandSearch(value);
                  setCandPage(1);
                }}
                placeholder="جستجوی نام، کد ملی، رشته یا واحد فعلی…"
                size="md"
                clearable={false}
              />
              <Select
                aria-label="جنسیت نیرو"
                items={genderItems}
                value={candGender}
                onValueChange={(v) => {
                  setCandGender(v);
                  setCandPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="منبع استخر نیرو"
                items={STAFF_POOL_ITEMS}
                value={candPoolFilter}
                onValueChange={(v) => {
                  setCandPoolFilter(v as StaffPoolFilter);
                  setCandPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="رشته تدریس نیرو"
                items={disciplineItems}
                value={candDisciplineId}
                onValueChange={(v) => {
                  setCandDisciplineId(v);
                  setCandPage(1);
                }}
                searchable
                searchPlaceholder="جستجوی رشته…"
                size="md"
              />
              <Select
                aria-label="سطح تطابق رشته نیرو"
                items={STAFF_DISC_SCOPE_ITEMS}
                value={candDiscScope}
                onValueChange={(v) => {
                  setCandDiscScope(v as StaffDisciplineFilter);
                  setCandPage(1);
                }}
                size="md"
              />
              <Select
                aria-label="ظرفیت باقی‌مانده"
                items={STAFF_CAPACITY_ITEMS}
                value={candCapacity}
                onValueChange={(v) => {
                  setCandCapacity(v as StaffCapacityFilter);
                  setCandPage(1);
                }}
                size="md"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={includeInactiveCand}
                  onChange={(e) => {
                    setIncludeInactiveCand(e.target.checked);
                    setCandPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                نمایش غیرشاغل و مرخصی
              </label>
            </div>
          </div>

          <ResponsiveDataView
            columns={candidateColumns}
            rows={pagedCandidates}
            cardListLabel="نیروهای آزاد و استخر"
            getRowKey={(row) => row.id}
            emptyState="نیرویی مطابق فیلترها پیدا نشد."
            renderCard={(row) => (
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/personnel/${row.id}`}
                      className="font-semibold text-sky-800 hover:underline"
                    >
                      {row.fullName}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {row.currentDisciplineName ?? row.primaryDisciplineName ?? "—"} ·{" "}
                      {row.gender ?? "نامشخص"}
                    </p>
                  </div>
                  <PoolBadge source={row.poolSource} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-700">
                    آزاد:{" "}
                    {hoursFa(
                      mode === "official"
                        ? row.availableHoursOfficial
                        : row.availableHoursSimulated
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="filled"
                    size="sm"
                    onClick={() => {
                      setMatchSlot(null);
                      setMatchCandidate(row);
                    }}
                  >
                    یافتن مدرسه
                  </Button>
                </div>
              </article>
            )}
          />

          <ClientPagination
            page={candPage}
            totalItems={filteredCandidates.length}
            pageSize={candPageSize}
            onPageChange={setCandPage}
            onPageSizeChange={(size) => {
              setCandPageSize(size);
              setCandPage(1);
            }}
          />
        </section>
      ) : null}

      {/* Tab 3: Draft Assignments */}
      {tab === "drafts" ? (
        <section aria-label="پیش‌نویس‌های ابلاغ" className="space-y-3">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={draftSearch}
                onValueChange={(value) => {
                  setDraftSearch(value);
                  setDraftPage(1);
                }}
                placeholder="جستجو در پیش‌نویس‌ها…"
                size="md"
                clearable={false}
                className="w-full sm:w-64"
              />
              {canEdit && filteredDrafts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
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
                  className="text-xs font-medium text-sky-800 hover:underline"
                >
                  انتخاب همه / لغو
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canExport ? (
                <a
                  href={exportHref("draft_plan")}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  اکسل برنامه جایابی
                </a>
              ) : null}
              {canEdit ? (
                <Button
                  type="button"
                  variant="filled"
                  size="md"
                  disabled={pending || selectedIdsList.length === 0}
                  onClick={() => handlePromoteSelected(selectedIdsList)}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  نهایی‌سازی انتخاب‌شده‌ها ({numberFa.format(selectedIdsList.length)})
                </Button>
              ) : null}
            </div>
          </div>

          <ResponsiveDataView
            columns={draftColumns}
            rows={pagedDrafts}
            cardListLabel="پیش‌نویس‌های ابلاغ"
            getRowKey={(row) => row.id}
            emptyState="هیچ ابلاغ پیش‌نویسی برای این سال تحصیلی ثبت نشده است."
            renderCard={(row) => (
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{row.fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.unitName} · {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType]}
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    {hoursFa(row.totalHours)}
                  </span>
                </div>
                {canEdit ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="filled"
                      size="sm"
                      disabled={pending}
                      onClick={() => handlePromoteSelected([row.id])}
                    >
                      نهایی‌سازی
                    </Button>
                    <Button
                      type="button"
                      variant="glass"
                      size="sm"
                      disabled={pending}
                      onClick={() => handleDeleteDraft(row)}
                    >
                      حذف
                    </Button>
                  </div>
                ) : null}
              </article>
            )}
          />

          <ClientPagination
            page={draftPage}
            totalItems={filteredDrafts.length}
            pageSize={draftPageSize}
            onPageChange={setDraftPage}
            onPageSizeChange={(size) => {
              setDraftPageSize(size);
              setDraftPage(1);
            }}
          />
        </section>
      ) : null}

      {/* Tab 4: Categorized Analytics */}
      {tab === "analysis" ? (
        <StaffingAnalysisTab
          openSlots={data.openSlots}
          surplusSlots={data.surplusSlots}
          candidates={data.candidates}
          mode={mode}
          onJumpToSlots={(next) => {
            setSlotUnitType(next.unitType ?? "school");
            setSlotEducationLevel(next.educationLevel ?? "");
            setSlotGender(next.gender ?? "");
            setSlotRole(next.role ?? "");
            setSlotDisciplineId(next.disciplineId ?? "");
            setSlotSearch(next.search ?? "");
            setOnlyUnmatched(Boolean(next.onlyUnmatched));
            setSlotPoolFilter("all");
            setSlotCoverage("all");
            setSlotPage(1);
            setTab("slots");
          }}
          onJumpToCandidates={(next) => {
            setCandPoolFilter(next.poolFilter ?? "all");
            setCandCapacity(next.capacity ?? "available");
            setIncludeInactiveCand(Boolean(next.includeInactive));
            setCandPage(1);
            setTab("candidates");
          }}
        />
      ) : null}

      {/* Match Dialog */}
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
        includeAdminUnits={slotUnitType !== "school"}
        hideServices={hideServices}
      />

      {/* Quick Yearly Obligated Hours Dialog */}
      <FormDialog
        open={Boolean(editingTarget)}
        onOpenChange={(next) => {
          if (!next) setEditingTarget(null);
        }}
        title="ویرایش سریع موظفی سالانه"
        description={
          editingTarget
            ? `${editingTarget.fullName} · سال ${data.academicYear?.title ?? ""}`
            : undefined
        }
      >
        <div className="space-y-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-700">
              سقف موظفی هفتگی (ساعت)
            </span>
            <Input
              type="number"
              min={0}
              max={60}
              step="0.5"
              dir="ltr"
              value={targetHoursInput}
              onValueChange={setTargetHoursInput}
              size="lg"
            />
          </label>

          {reductionReasons.length > 0 ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-700">
                دلیل تغییر / تقلیل (اختیاری)
              </span>
              <Select
                items={[
                  { value: "", label: "بدون توضیح" },
                  ...reductionReasons,
                ]}
                value={targetReasonInput}
                onValueChange={setTargetReasonInput}
                size="lg"
              />
            </label>
          ) : null}

          {targetError ? (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {targetError}
            </p>
          ) : null}

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="filled"
              size="lg"
              disabled={pending}
              onClick={handleSaveTarget}
            >
              {pending ? "در حال ذخیره…" : "ذخیره موظفی"}
            </Button>
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => setEditingTarget(null)}
            >
              انصراف
            </Button>
          </div>
        </div>
      </FormDialog>
    </main>
  );
}
