import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ClipboardList,
  MapPin,
  Pencil,
  Phone,
  Users,
} from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { MetaItem } from "@/components/ui/meta-item";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { formatJalaliDate } from "@/core/jalali";
import { hasPermission, NotFoundError } from "@/core/rbac/permissions";
import {
  buildCatalogLabelMap,
  DEFAULT_UNIT_TYPE_LABELS,
} from "@/modules/catalogs/categories";
import {
  listAcademicYears,
  listCatalogOptionsByCategories,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import {
  getOrgUnitDetail,
  listOrgUnitAssignments,
  listUnitStaffingNeeds,
} from "@/modules/org-units/service";
import { requirePageUser } from "../../access";
import { StatusBadge, UnitTypeBadge } from "../badges";
import { ArchiveOrgUnitButton } from "./archive-unit-button";
import { DeleteNeedButton } from "./need-row-actions";
import { StaffingNeedForm } from "./staffing-need-form";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;

type NeedRow = Awaited<ReturnType<typeof listUnitStaffingNeeds>>[number];
type AssignmentRow = Awaited<ReturnType<typeof listOrgUnitAssignments>>[number];

export default async function OrgUnitDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const user = await requirePageUser("org_units:view");
  const canEdit = hasPermission(user, "org_units:edit");
  const { id } = await params;
  const query = await searchParams;
  const editId = (Array.isArray(query.edit) ? query.edit[0] : query.edit) ?? "";

  let unit;
  let years;
  let positions;
  let disciplines;
  let unitTypeOptions;
  try {
    [unit, years, positions, disciplines, unitTypeOptions] = await Promise.all([
      getOrgUnitDetail(user, id),
      listAcademicYears(user),
      listPositions(user),
      listTeachingDisciplines(user),
      listCatalogOptionsByCategories(user, ["unit_type"]),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }
  const currentYear = years.find((year) => year.isCurrent) ?? years[0] ?? null;
  const unitTypeLabels = buildCatalogLabelMap(
    unitTypeOptions.unit_type,
    DEFAULT_UNIT_TYPE_LABELS
  );
  const [needs, allUnitAssignments] = currentYear
    ? await Promise.all([
        listUnitStaffingNeeds(user, id, currentYear.id),
        listOrgUnitAssignments(user, id, currentYear.id, {
          includeDrafts: true,
        }),
      ])
    : [[], []];
  const unitAssignments = allUnitAssignments.filter(
    (item) => item.status === "active"
  );
  const draftAssignments = allUnitAssignments.filter(
    (item) => item.status === "draft"
  );
  const draftHoursTotal = draftAssignments.reduce(
    (sum, item) =>
      sum + Number(item.obligatedHours || 0) + Number(item.nonObligatedHours || 0),
    0
  );
  const editingNeed = editId
    ? needs.find((need) => need.id === editId)
    : undefined;

  const totalNeedHours = needs.reduce(
    (sum, item) => sum + Number(item.requiredHours || 0),
    0
  );
  const totalAssignedHours = unitAssignments.reduce(
    (sum, item) =>
      sum + Number(item.obligatedHours || 0) + Number(item.nonObligatedHours || 0),
    0
  );
  const balanceHours = totalAssignedHours - totalNeedHours;

  interface RoleBalanceRow {
    key: string;
    roleType: string;
    disciplineName: string | null;
    requiredHours: number;
    activeObligatedHours: number;
    activeNonObligatedHours: number;
    activeTotalHours: number;
    draftHours: number;
    balanceHours: number;
    status: "shortage" | "surplus" | "balanced";
  }

  const roleBalanceMap = new Map<string, RoleBalanceRow>();
  const ensureBalanceRow = (
    roleType: string,
    teachingDisciplineId: string | null,
    disciplineName: string | null
  ) => {
    const discKey = teachingDisciplineId ?? "__none__";
    const key = `${roleType}::${discKey}`;
    let row = roleBalanceMap.get(key);
    if (!row) {
      row = {
        key,
        roleType,
        disciplineName,
        requiredHours: 0,
        activeObligatedHours: 0,
        activeNonObligatedHours: 0,
        activeTotalHours: 0,
        draftHours: 0,
        balanceHours: 0,
        status: "balanced",
      };
      roleBalanceMap.set(key, row);
    } else if (!row.disciplineName && disciplineName) {
      row.disciplineName = disciplineName;
    }
    return row;
  };

  for (const need of needs) {
    const row = ensureBalanceRow(
      need.roleType,
      need.teachingDisciplineId,
      need.disciplineName
    );
    row.requiredHours += Number(need.requiredHours || 0);
  }
  for (const item of unitAssignments) {
    const row = ensureBalanceRow(
      item.roleType,
      item.teachingDisciplineId,
      item.disciplineName
    );
    const ob = Number(item.obligatedHours || 0);
    const nonOb = Number(item.nonObligatedHours || 0);
    row.activeObligatedHours += ob;
    row.activeNonObligatedHours += nonOb;
    row.activeTotalHours += ob + nonOb;
  }
  for (const item of draftAssignments) {
    const row = ensureBalanceRow(
      item.roleType,
      item.teachingDisciplineId,
      item.disciplineName
    );
    row.draftHours +=
      Number(item.obligatedHours || 0) + Number(item.nonObligatedHours || 0);
  }

  const roleBalanceRows: RoleBalanceRow[] = Array.from(roleBalanceMap.values())
    .map((row) => {
      const bal = Math.round((row.activeTotalHours - row.requiredHours) * 100) / 100;
      const status: RoleBalanceRow["status"] =
        bal < 0 ? "shortage" : bal > 0 ? "surplus" : "balanced";
      return { ...row, balanceHours: bal, status };
    })
    .sort((a, b) => {
      const aMismatch = a.balanceHours === 0 ? 1 : 0;
      const bMismatch = b.balanceHours === 0 ? 1 : 0;
      if (aMismatch !== bMismatch) return aMismatch - bMismatch;
      if (Math.abs(b.balanceHours) !== Math.abs(a.balanceHours)) {
        return Math.abs(b.balanceHours) - Math.abs(a.balanceHours);
      }
      return (a.disciplineName ?? a.roleType).localeCompare(
        b.disciplineName ?? b.roleType,
        "fa"
      );
    });

  const balanceStatusBadge = (status: RoleBalanceRow["status"]) => {
    if (status === "shortage") {
      return (
        <span className="inline-flex whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/80">
          کمبود
        </span>
      );
    }
    if (status === "surplus") {
      return (
        <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
          مازاد
        </span>
      );
    }
    return (
      <span className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80">
        تراز
      </span>
    );
  };

  const formatSignedHours = (val: number) => (
    <span
      className={`font-semibold ${
        val < 0 ? "text-rose-700" : val > 0 ? "text-emerald-700" : "text-slate-600"
      }`}
    >
      <span dir="ltr" className="inline-block">
        {val > 0
          ? `+${numberFa.format(val)}`
          : val < 0
            ? `−${numberFa.format(Math.abs(val))}`
            : "۰"}
      </span>{" "}
      ساعت
    </span>
  );

  const roleBalanceColumns: DataColumn<RoleBalanceRow>[] = [
    {
      key: "role",
      header: "نقش / رشته",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">
            {ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
          </p>
          {row.disciplineName ? (
            <p className="text-[11px] text-slate-500">{row.disciplineName}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "required",
      header: "نیاز",
      render: (row) => hoursFa(row.requiredHours),
    },
    {
      key: "assigned",
      header: "ابلاغ فعال",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-slate-800">{hoursFa(row.activeTotalHours)}</p>
          {row.activeTotalHours > 0 ? (
            <p className="text-[11px] text-slate-500">
              موظف: {numberFa.format(row.activeObligatedHours)} · غیرموظف:{" "}
              {numberFa.format(row.activeNonObligatedHours)}
            </p>
          ) : null}
        </div>
      ),
    },
    ...(draftAssignments.length > 0
      ? [
          {
            key: "draft",
            header: "پیش‌نویس",
            render: (row: RoleBalanceRow) =>
              row.draftHours > 0 ? hoursFa(row.draftHours) : "—",
          },
        ]
      : []),
    {
      key: "balance",
      header: "تراز",
      render: (row) => formatSignedHours(row.balanceHours),
    },
    {
      key: "status",
      header: "وضعیت",
      render: (row) => balanceStatusBadge(row.status),
    },
  ];

  const facilities = [
    { label: "کلاس درس", count: unit.classroomCount },
    { label: "اتاق رایانه", count: unit.computerRoomCount },
    { label: "دانش‌آموز خوابگاهی", count: unit.dormStudentCount },
    { label: "دانش‌آموز تلفیقی", count: unit.inclusiveStudentCount },
    { label: "آزمایشگاه", count: unit.labCount },
    { label: "کارگاه", count: unit.workshopCount },
    { label: "کامپیوتر سایت", count: unit.siteComputerCount },
    { label: "آشپزخانه", count: unit.kitchenCount },
    { label: "سلف سرویس", count: unit.diningHallCount },
    { label: "اتاق سرایداری", count: unit.janitorRoomCount },
  ].filter((item) => typeof item.count === "number" && item.count > 0);
  const manualOverrides = unit.sourceMeta?.manualOverrides ?? [];

  const shiftLabel = [unit.shiftType, unit.subShiftType]
    .filter(Boolean)
    .join(" / ");

  const needColumns: DataColumn<NeedRow>[] = [
    {
      key: "role",
      header: "نقش / سمت",
      render: (need) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">
            {ROLE_TYPE_LABELS[need.roleType] ?? need.roleType}
          </p>
          {need.positionTitle ? (
            <p className="text-[11px] text-slate-500">{need.positionTitle}</p>
          ) : null}
          {need.externalKey ? (
            <p dir="ltr" className="w-fit text-[10px] text-slate-400">
              #{need.externalKey}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "discipline",
      header: "رشته تدریس",
      render: (need) => need.disciplineName ?? "—",
    },
    {
      key: "hours",
      header: "ساعت",
      render: (need) => hoursFa(Number(need.requiredHours)),
    },
    {
      key: "headcount",
      header: "نفر",
      render: (need) =>
        need.requiredHeadcount !== null
          ? numberFa.format(need.requiredHeadcount)
          : "—",
    },
    {
      key: "notes",
      header: "یادداشت",
      render: (need) => need.notes ?? "—",
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "عملیات",
            render: (need: NeedRow) => (
              <div className="flex items-center gap-2">
                <Link
                  href={`/org-units/${unit.id}?edit=${need.id}`}
                  className="text-xs font-medium text-sky-800 hover:underline"
                >
                  ویرایش
                </Link>
                <DeleteNeedButton needId={need.id} orgUnitId={unit.id} />
              </div>
            ),
          },
        ]
      : []),
  ];

  const assignmentColumns: DataColumn<AssignmentRow>[] = [
    {
      key: "personnel",
      header: "پرسنل",
      render: (item) => (
        <div className="space-y-0.5">
          <Link
            href={`/personnel/${item.personnelId}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {item.firstName} {item.lastName}
          </Link>
          <p dir="ltr" className="w-fit text-[11px] text-slate-500">
            {item.nationalCode}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "نقش / سمت",
      render: (item) => (
        <div className="space-y-0.5">
          <p className="text-slate-800">
            {ROLE_TYPE_LABELS[item.roleType] ?? item.roleType}
          </p>
          {item.positionTitle ? (
            <p className="text-[11px] text-slate-500">{item.positionTitle}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "discipline",
      header: "رشته تدریس",
      render: (item) => item.disciplineName ?? "—",
    },
    {
      key: "obligated",
      header: "موظف",
      render: (item) => hoursFa(Number(item.obligatedHours)),
    },
    {
      key: "nonObligated",
      header: "غیرموظف",
      render: (item) => hoursFa(Number(item.nonObligatedHours)),
    },
    {
      key: "decree",
      header: "شماره ابلاغ",
      render: (item) =>
        item.decreeNumber ? (
          <span dir="ltr" className="inline-block text-xs text-slate-600">
            {item.decreeNumber}
          </span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <main className="space-y-4">
      <Link
        href="/org-units"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به فهرست واحدها
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900">{unit.name}</h1>
            {unit.unitSubtype && unit.unitSubtype !== "مدرسه" ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {unit.unitSubtype}
              </span>
            ) : null}
          </div>
          <p dir="ltr" className="w-fit text-xs text-slate-500">
            {unit.unitCode}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UnitTypeBadge type={unit.unitType} labels={unitTypeLabels} />
          {unit.isPoolUnit === true ? (
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-200/70">
              استخر نیرو (دستی)
            </span>
          ) : unit.isPoolUnit === false ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/70">
              غیراستخر (دستی)
            </span>
          ) : null}
          <StatusBadge active={unit.isActive} />
          {canEdit ? (
            <>
              <Link
                href={`/org-units/${unit.id}/edit`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-white"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                ویرایش واحد
              </Link>
              <ArchiveOrgUnitButton orgUnitId={unit.id} name={unit.name} />
            </>
          ) : null}
        </div>
      </header>

      <section
        aria-label="مشخصات واحد"
        className="glass-panel rounded-2xl p-4 sm:p-5"
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetaItem label="دوره تحصیلی" value={unit.educationLevel ?? "—"} />
          <MetaItem
            label="شیوه / زیرشیوه"
            value={
              [unit.modality, unit.subModality].filter(Boolean).join(" / ") || "—"
            }
          />
          <MetaItem label="شرح وضعیت فعالیت" value={unit.activityStatus ?? "—"} />
          <MetaItem label="نوع اداره" value={unit.governanceType ?? "—"} />
          <MetaItem label="جنسیت" value={unit.genderType ?? "—"} />
          <MetaItem label="نوبت / زیرنوبت" value={shiftLabel || "—"} />
          <MetaItem label="محل استقرار" value={unit.locationType ?? "—"} />
          <MetaItem label="وضعیت ضمیمه" value={unit.annexStatus ?? "—"} />
          <MetaItem label="نوع مجتمع" value={unit.complexType ?? "—"} />
          <MetaItem
            label="درجه مدرسه"
            value={
              typeof unit.schoolGrade === "number"
                ? numberFa.format(unit.schoolGrade)
                : "—"
            }
          />
          <MetaItem
            label="مدرسه مادر"
            value={
              unit.parentSchool ? (
                <Link
                  href={`/org-units/${unit.parentSchool.id}`}
                  className="font-medium text-sky-800 hover:underline"
                >
                  {unit.parentSchool.name}{" "}
                  <span dir="ltr" className="inline-block text-[11px] text-slate-500">
                    ({unit.parentSchool.unitCode})
                  </span>
                </Link>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="کد منطقه / واحد مادر"
            value={
              unit.parentUnitCode ? (
                <span dir="ltr" className="inline-block">
                  {unit.parentUnitCode}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="استان / منطقه"
            value={
              [unit.province, unit.district].filter(Boolean).join(" / ") || "—"
            }
          />
          <MetaItem
            label="دانش‌آموزان"
            value={
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {numberFa.format(unit.studentCount)}
                {typeof unit.studentCountTotal === "number" &&
                unit.studentCountTotal !== unit.studentCount ? (
                  <span className="text-[11px] text-slate-500">
                    (کل: {numberFa.format(unit.studentCountTotal)})
                  </span>
                ) : null}
              </span>
            }
          />
          <MetaItem
            label="تلفن"
            value={
              unit.phone ? (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <Phone
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  {unit.phone}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="کد پستی"
            value={
              unit.postalCode ? (
                <span dir="ltr" className="inline-block">
                  {unit.postalCode}
                </span>
              ) : (
                "—"
              )
            }
          />
          <div className="space-y-0.5 sm:col-span-2 lg:col-span-2">
            <dt className="text-[11px] text-slate-500">نشانی</dt>
            <dd className="flex items-start gap-1 text-sm text-slate-700">
              <MapPin
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              {unit.address ?? "—"}
            </dd>
          </div>
        </dl>

        {facilities.length > 0 || unit.isShahed || unit.isQuranic ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {unit.isShahed ? (
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200/70">
                شاهد
              </span>
            ) : null}
            {unit.isQuranic ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
                قرآنی
              </span>
            ) : null}
            {facilities.map((item) => (
              <span
                key={item.label}
                className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200/70"
              >
                {item.label}: {numberFa.format(item.count)}
              </span>
            ))}
          </div>
        ) : null}

        {unit.annexes && unit.annexes.length > 0 ? (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-medium text-slate-500">
              مدارس / واحدهای ضمیمه ({numberFa.format(unit.annexes.length)})
            </p>
            <div className="flex flex-wrap gap-2">
              {unit.annexes.map((annex) => (
                <Link
                  key={annex.id}
                  href={`/org-units/${annex.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 ring-1 ring-sky-200/70 hover:bg-sky-100"
                >
                  <span>{annex.name}</span>
                  <span dir="ltr" className="text-[10px] text-sky-600">
                    {annex.unitCode}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {manualOverrides.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span>ویرایش دستی‌شده (محافظت‌شده در ایمپورت):</span>
            {manualOverrides.map((field) => (
              <span
                key={field}
                dir="ltr"
                className="rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[10px] text-amber-800 ring-1 ring-amber-200/70"
              >
                {field}
              </span>
            ))}
          </div>
        ) : null}

        <footer className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-500">
          ثبت: {unit.createdByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(unit.createdAt)}</span>
          {" · "}آخرین ویرایش: {unit.updatedByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(unit.updatedAt)}</span>
        </footer>
      </section>

      {currentYear ? (
        <section
          aria-label="تراز ساعت واحد"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-[11px] text-slate-500">ساعت نیاز</p>
            <p className="mt-1 text-base font-bold text-slate-900">
              {hoursFa(totalNeedHours)}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-[11px] text-slate-500">ساعت موجود (ابلاغ فعال)</p>
            <p className="mt-1 text-base font-bold text-sky-800">
              {hoursFa(totalAssignedHours)}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-[11px] text-slate-500">تراز (موجود − نیاز)</p>
            <p
              className={`mt-1 text-base font-bold ${
                balanceHours < 0
                  ? "text-rose-700"
                  : balanceHours > 0
                    ? "text-emerald-700"
                    : "text-slate-900"
              }`}
            >
              <span dir="ltr" className="inline-block">
                {balanceHours > 0 ? `+${numberFa.format(balanceHours)}` : numberFa.format(balanceHours)}
              </span>{" "}
              ساعت
            </p>
          </div>
        </section>
      ) : null}

      {currentYear && roleBalanceRows.length > 0 ? (
        <section aria-label="تراز به تفکیک نقش و رشته" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <ClipboardList className="h-4 w-4 text-sky-700" aria-hidden="true" />
              تراز به تفکیک نقش و رشته
            </h2>
            <span className="text-[11px] text-slate-500">
              {numberFa.format(roleBalanceRows.filter((r) => r.status === "shortage").length)}{" "}
              کمبود ·{" "}
              {numberFa.format(roleBalanceRows.filter((r) => r.status === "surplus").length)}{" "}
              مازاد ·{" "}
              {numberFa.format(roleBalanceRows.filter((r) => r.status === "balanced").length)}{" "}
              تراز
            </span>
          </div>

          <ResponsiveDataView
            columns={roleBalanceColumns}
            rows={roleBalanceRows}
            cardListLabel="تراز به تفکیک نقش و رشته"
            getRowKey={(row) => row.key}
            renderCard={(row) => (
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
                    </p>
                    {row.disciplineName ? (
                      <p className="text-xs text-slate-500">{row.disciplineName}</p>
                    ) : null}
                  </div>
                  {balanceStatusBadge(row.status)}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                  <div>
                    <span className="block text-[10px] text-slate-400">نیاز</span>
                    {hoursFa(row.requiredHours)}
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">ابلاغ فعال</span>
                    {hoursFa(row.activeTotalHours)}
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">تراز</span>
                    {formatSignedHours(row.balanceHours)}
                  </div>
                </div>
              </article>
            )}
          />
        </section>
      ) : null}

      <section aria-label="نیازسنجی ساعتی" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Building2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
            نیازسنجی ساعتی
            {currentYear ? (
              <span className="text-[11px] font-normal text-slate-500">
                سال تحصیلی{" "}
                <span dir="ltr" className="inline-block">
                  {currentYear.code}
                </span>
              </span>
            ) : null}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">
              {numberFa.format(needs.length)} نیاز ثبت‌شده
            </span>
            {currentYear && canEdit ? (
              <StaffingNeedForm
                key={editingNeed?.id ?? "new"}
                orgUnitId={unit.id}
                academicYearId={currentYear.id}
                positions={positions.map((pos) => ({
                  id: pos.id,
                  title: pos.title,
                }))}
                disciplines={disciplines}
                editing={
                  editingNeed
                    ? {
                        externalKey: editingNeed.externalKey ?? "",
                        roleType: editingNeed.roleType,
                        positionId: editingNeed.positionId ?? "",
                        disciplineId: editingNeed.teachingDisciplineId ?? "",
                        hours: String(Number(editingNeed.requiredHours)),
                        headcount:
                          editingNeed.requiredHeadcount !== null
                            ? String(editingNeed.requiredHeadcount)
                            : "",
                        notes: editingNeed.notes ?? "",
                      }
                    : undefined
                }
              />
            ) : null}
          </div>
        </div>

        {!currentYear ? (
          <p className="glass-panel rounded-2xl border-dashed p-6 text-center text-sm text-slate-500">
            سال تحصیلی تعریف نشده است؛ ابتدا سال تحصیلی را در کاتالوگ‌ها ثبت
            کنید.
          </p>
        ) : (
          <div className="min-w-0">
            <ResponsiveDataView
              columns={needColumns}
              rows={needs}
              cardListLabel="نیازهای ساعتی واحد"
              getRowKey={(need) => need.id}
              emptyState="برای این واحد هنوز نیاز ساعتی ثبت نشده است."
              renderCard={(need) => (
                <article className="glass-panel space-y-2 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {ROLE_TYPE_LABELS[need.roleType] ?? need.roleType}
                      </p>
                      {need.positionTitle ? (
                        <p className="text-[11px] text-slate-500">
                          {need.positionTitle}
                        </p>
                      ) : null}
                    </div>
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-200/70">
                      {hoursFa(Number(need.requiredHours))}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    رشته: {need.disciplineName ?? "بدون رشته"}
                    {need.requiredHeadcount !== null
                      ? ` · نفر: ${numberFa.format(need.requiredHeadcount)}`
                      : ""}
                  </p>
                  {need.notes ? (
                    <p className="text-[11px] leading-5 text-slate-500">
                      {need.notes}
                    </p>
                  ) : null}
                  {canEdit ? (
                    <div className="flex items-center gap-3 border-t border-slate-100 pt-2">
                      <Link
                        href={`/org-units/${unit.id}?edit=${need.id}`}
                        className="text-xs font-medium text-sky-800 hover:underline"
                      >
                        ویرایش
                      </Link>
                      <DeleteNeedButton needId={need.id} orgUnitId={unit.id} />
                    </div>
                  ) : null}
                </article>
              )}
            />
          </div>
        )}
      </section>

      {currentYear ? (
        <section aria-label="ابلاغ‌های واحد" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <ClipboardList
                className="h-4 w-4 text-sky-700"
                aria-hidden="true"
              />
              ابلاغ‌های فعال واحد
            </h2>
            <span className="text-[11px] text-slate-500">
              {numberFa.format(unitAssignments.length)} ابلاغ
            </span>
          </div>

          <ResponsiveDataView
            columns={assignmentColumns}
            rows={unitAssignments}
            cardListLabel="ابلاغ‌های فعال واحد"
            getRowKey={(item) => item.id}
            emptyState="ابلاغ فعالی برای این واحد در سال تحصیلی جاری ثبت نشده است."
            renderCard={(item) => (
              <article className="glass-panel space-y-1.5 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/personnel/${item.personnelId}`}
                    className="font-semibold text-sky-800 hover:underline"
                  >
                    {item.firstName} {item.lastName}
                  </Link>
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                    {hoursFa(
                      Number(item.obligatedHours) +
                        Number(item.nonObligatedHours)
                    )}
                  </span>
                </div>
                <p dir="ltr" className="w-fit text-[11px] text-slate-500">
                  {item.nationalCode}
                </p>
                <p className="text-xs text-slate-600">
                  {item.positionTitle ??
                    ROLE_TYPE_LABELS[item.roleType] ??
                    item.roleType}
                  {item.disciplineName ? ` · ${item.disciplineName}` : ""}
                </p>
              </article>
            )}
          />
        </section>
      ) : null}

      {currentYear && draftAssignments.length > 0 ? (
        <section aria-label="پیش‌نویس‌های ابلاغ واحد" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-indigo-900">
              <ClipboardList
                className="h-4 w-4 text-indigo-600"
                aria-hidden="true"
              />
              پیش‌نویس‌های در انتظار نهایی‌سازی
            </h2>
            <span className="inline-flex items-center gap-2 text-[11px] text-indigo-700">
              <span>
                {numberFa.format(draftAssignments.length)} ردیف ·{" "}
                {hoursFa(draftHoursTotal)}
              </span>
              <Link href="/staffing/drafts" className="font-medium hover:underline">
                مدیریت در جایابی
              </Link>
            </span>
          </div>

          <ResponsiveDataView
            columns={assignmentColumns}
            rows={draftAssignments}
            cardListLabel="پیش‌نویس‌های ابلاغ واحد"
            getRowKey={(item) => item.id}
            emptyState=""
            renderCard={(item) => (
              <article className="glass-panel space-y-1.5 rounded-2xl border-indigo-200/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/personnel/${item.personnelId}`}
                    className="font-semibold text-indigo-800 hover:underline"
                  >
                    {item.firstName} {item.lastName}
                  </Link>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200/70">
                    پیش‌نویس ·{" "}
                    {hoursFa(
                      Number(item.obligatedHours) +
                        Number(item.nonObligatedHours)
                    )}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {item.positionTitle ??
                    ROLE_TYPE_LABELS[item.roleType] ??
                    item.roleType}
                  {item.disciplineName ? ` · ${item.disciplineName}` : ""}
                </p>
              </article>
            )}
          />
        </section>
      ) : null}
    </main>
  );
}
