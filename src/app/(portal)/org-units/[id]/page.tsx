import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, Building2, MapPin, Phone, Users } from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { formatJalaliDate } from "@/core/jalali";
import { NotFoundError } from "@/core/rbac/permissions";
import {
  listTeachingDisciplines,
  listAcademicYears,
} from "@/modules/catalogs/service";
import {
  getOrgUnitDetail,
  listUnitStaffingNeeds,
} from "@/modules/org-units/service";
import { requirePageUser } from "../../access";
import { ROLE_LABELS, StatusBadge, UnitTypeBadge } from "../badges";
import { DeleteNeedButton } from "./need-row-actions";
import { StaffingNeedForm } from "./staffing-need-form";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;

type NeedRow = Awaited<ReturnType<typeof listUnitStaffingNeeds>>[number];

function MetaItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-800">{value}</dd>
    </div>
  );
}

export default async function OrgUnitDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const user = await requirePageUser("org_units:view");
  const { id } = await params;
  const query = await searchParams;
  const editId = (Array.isArray(query.edit) ? query.edit[0] : query.edit) ?? "";

  let unit;
  try {
    unit = await getOrgUnitDetail(user, id);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const [years, disciplines] = await Promise.all([
    listAcademicYears(user),
    listTeachingDisciplines(user),
  ]);
  const currentYear = years.find((year) => year.isCurrent) ?? years[0] ?? null;
  const needs = currentYear
    ? await listUnitStaffingNeeds(user, id, currentYear.id)
    : [];
  const editingNeed = editId
    ? needs.find((need) => need.id === editId)
    : undefined;

  const columns: DataColumn<NeedRow>[] = [
    {
      key: "role",
      header: "نقش",
      render: (need) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">
            {ROLE_LABELS[need.roleType] ?? need.roleType}
          </p>
          {need.positionTitle ? (
            <p className="text-[11px] text-slate-500">{need.positionTitle}</p>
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
    {
      key: "actions",
      header: "عملیات",
      render: (need) => (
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
          <h1 className="text-lg font-bold text-slate-900">{unit.name}</h1>
          <p dir="ltr" className="w-fit text-xs text-slate-500">
            {unit.unitCode}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <UnitTypeBadge type={unit.unitType} />
          <StatusBadge active={unit.isActive} />
        </div>
      </header>

      <section
        aria-label="مشخصات واحد"
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetaItem
            label="دوره تحصیلی"
            value={unit.educationLevel ?? "—"}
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
          <div className="space-y-0.5 sm:col-span-2 lg:col-span-4">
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

        <footer className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-500">
          ثبت: {unit.createdByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(unit.createdAt)}</span>
          {" · "}آخرین ویرایش: {unit.updatedByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(unit.updatedAt)}</span>
        </footer>
      </section>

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
          <span className="text-[11px] text-slate-500">
            {numberFa.format(needs.length)} نیاز ثبت‌شده
          </span>
        </div>

        {!currentYear ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6 text-center text-sm text-slate-500">
            سال تحصیلی تعریف نشده است؛ ابتدا سال تحصیلی را در کاتالوگ‌ها ثبت
            کنید.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
            <div className="min-w-0">
              <ResponsiveDataView
                columns={columns}
                rows={needs}
                cardListLabel="نیازهای ساعتی واحد"
                getRowKey={(need) => need.id}
                emptyState="برای این واحد هنوز نیاز ساعتی ثبت نشده است."
                renderCard={(need) => (
                  <article className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {ROLE_LABELS[need.roleType] ?? need.roleType}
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
                    <div className="flex items-center gap-3 border-t border-slate-100 pt-2">
                      <Link
                        href={`/org-units/${unit.id}?edit=${need.id}`}
                        className="text-xs font-medium text-sky-800 hover:underline"
                      >
                        ویرایش
                      </Link>
                      <DeleteNeedButton needId={need.id} orgUnitId={unit.id} />
                    </div>
                  </article>
                )}
              />
            </div>

            <StaffingNeedForm
              orgUnitId={unit.id}
              academicYearId={currentYear.id}
              disciplines={disciplines}
              editing={
                editingNeed
                  ? {
                      roleType: editingNeed.roleType,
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
          </div>
        )}
      </section>
    </main>
  );
}
