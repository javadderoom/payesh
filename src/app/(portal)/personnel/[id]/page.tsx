import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ClipboardList, GraduationCap, Pencil, UserRound } from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { MetaItem } from "@/components/ui/meta-item";
import { formatJalaliDate } from "@/core/jalali";
import {
  hasPermission,
  NotFoundError,
} from "@/core/rbac/permissions";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import {
  buildCatalogLabelMap,
  DEFAULT_STAFF_CATEGORY_LABELS,
} from "@/modules/catalogs/categories";
import {
  listAcademicYears,
  listCatalogOptionsByCategories,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { listOrgUnitOptions } from "@/modules/org-units/service";
import { getPersonnelDetail } from "@/modules/personnel/personnel-service";
import { requirePageUser } from "../../access";
import { requestIp } from "../../request-ip";
import { ArchivePersonnelButton } from "./archive-personnel-button";
import { AssignmentRowsForm } from "./assignment-rows-form";
import { DeleteAssignmentButton } from "./delete-assignment-button";
import { EditAssignmentDialog } from "./edit-assignment-dialog";
import { YearlyProfileForm } from "./yearly-profile-form";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;

function formatServiceDuration(
  years: number | null,
  months: number | null,
  days: number | null
): string {
  const parts: string[] = [];
  if (years !== null && years !== undefined) {
    parts.push(`${numberFa.format(years)} سال`);
  }
  if (months !== null && months !== undefined) {
    parts.push(`${numberFa.format(months)} ماه`);
  }
  if (days !== null && days !== undefined) {
    parts.push(`${numberFa.format(days)} روز`);
  }
  return parts.length > 0 ? parts.join(" و ") : "—";
}

const ASSIGNMENT_STATUS: Record<
  string,
  { label: string; className: string }
> = {
  active: {
    label: "فعال",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  },
  draft: {
    label: "پیش‌نویس",
    className: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
  },
  transferred: {
    label: "منتقل‌شده",
    className: "bg-amber-50 text-amber-700 ring-amber-200/70",
  },
  ended: {
    label: "پایان‌یافته",
    className: "bg-slate-100 text-slate-500 ring-slate-200",
  },
};

type PersonDetail = Awaited<ReturnType<typeof getPersonnelDetail>>;
type AssignmentRow = PersonDetail["assignments"][number];

function AssignmentStatusBadge({ status }: { status: string }) {
  const badge = ASSIGNMENT_STATUS[status] ?? ASSIGNMENT_STATUS.ended;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${badge.className}`}
    >
      {badge.label}
    </span>
  );
}

export default async function PersonnelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("personnel:view");
  const { id } = await params;

  let person: PersonDetail;
  try {
    person = await getPersonnelDetail(user, id, await requestIp());
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const canEdit = hasPermission(user, "personnel:edit");
  const canViewUnits = hasPermission(user, "org_units:view");

  const [years, positions, disciplines, catalogOptions] =
    await Promise.all([
      listAcademicYears(user),
      listPositions(user),
      listTeachingDisciplines(user),
      listCatalogOptionsByCategories(user, [
        "staff_category",
        "reduction_reason",
      ]),
    ]);
  const currentYear = years.find((year) => year.isCurrent) ?? years[0] ?? null;
  const staffCategoryLabels = buildCatalogLabelMap(
    catalogOptions.staff_category,
    DEFAULT_STAFF_CATEGORY_LABELS
  );
  const reductionReasons = catalogOptions.reduction_reason;

  const orgUnitOptions =
    canEdit && canViewUnits
      ? await listOrgUnitOptions(user, { onlyActive: true })
      : [];

  const fullName = [person.firstName, person.lastName]
    .filter(Boolean)
    .join(" ");
  const manualOverrides = person.sourceMeta?.manualOverrides ?? [];
  const activeHours = person.assignments.reduce(
    (total, assignment) => {
      if (assignment.status !== "active") return total;
      return {
        obligated: total.obligated + Number(assignment.obligatedHours),
        nonObligated:
          total.nonObligated + Number(assignment.nonObligatedHours),
      };
    },
    { obligated: 0, nonObligated: 0 }
  );
  const draftHours = person.assignments.reduce(
    (total, assignment) => {
      if (assignment.status !== "draft") return total;
      return {
        obligated: total.obligated + Number(assignment.obligatedHours),
        nonObligated:
          total.nonObligated + Number(assignment.nonObligatedHours),
      };
    },
    { obligated: 0, nonObligated: 0 }
  );

  const assignmentColumns: DataColumn<AssignmentRow>[] = [
    {
      key: "year",
      header: "سال",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.academicYearCode}
        </span>
      ),
    },
    {
      key: "unit",
      header: "واحد",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">{row.orgUnitName}</p>
          <p dir="ltr" className="text-right text-[11px] text-slate-500">
            {row.orgUnitCode}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "سمت / نقش",
      render: (row) => (
        <div className="space-y-0.5">
          <p>{row.positionTitle ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}</p>
          {row.positionTitle ? (
            <p className="text-[11px] text-slate-500">
              {ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "discipline",
      header: "رشته",
      render: (row) => row.disciplineName ?? "—",
    },
    {
      key: "obligated",
      header: "موظف",
      render: (row) => hoursFa(Number(row.obligatedHours)),
    },
    {
      key: "nonObligated",
      header: "غیرموظف",
      render: (row) => hoursFa(Number(row.nonObligatedHours)),
    },
    {
      key: "status",
      header: "وضعیت",
      render: (row) => <AssignmentStatusBadge status={row.status} />,
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "عملیات",
            render: (row: AssignmentRow) => (
              <div className="flex items-center gap-2">
                {orgUnitOptions.length > 0 ? (
                  <EditAssignmentDialog
                    personnelId={person.id}
                    assignment={row}
                    orgUnits={orgUnitOptions}
                    positions={positions}
                    disciplines={disciplines}
                  />
                ) : null}
                <DeleteAssignmentButton
                  assignmentId={row.id}
                  personnelId={person.id}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <main className="space-y-4">
      <Link
        href="/personnel"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به فهرست پرسنل
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">{fullName}</h1>
          <p dir="ltr" className="w-fit text-xs text-slate-500">
            {person.nationalCode}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200/70">
            {staffCategoryLabels[person.staffCategory] ?? "نامشخص"}
          </span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-200/70">
            {person.employmentStatus}
          </span>
          {canEdit ? (
            <>
              <Link
                href={`/personnel/${person.id}/edit`}
                className="inline-flex items-center gap-1 rounded-full border border-sky-200/70 bg-sky-50/80 px-2.5 py-0.5 font-medium text-sky-800 transition-colors hover:bg-sky-100"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                ویرایش مشخصات
              </Link>
              <ArchivePersonnelButton
                personnelId={person.id}
                fullName={fullName}
              />
            </>
          ) : null}
        </div>
      </header>

      <section
        aria-label="مشخصات پرسنلی"
        className="glass-panel rounded-2xl p-4 sm:p-5"
      >
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetaItem
            label="شماره پرسنلی"
            value={
              person.personnelCode ? (
                <span dir="ltr" className="inline-block">
                  {person.personnelCode}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem label="نام پدر" value={person.fatherName ?? "—"} />
          <MetaItem label="جنسیت" value={person.gender ?? "—"} />
          <MetaItem
            label="تاریخ تولد"
            value={
              person.birthDate ? (
                <span dir="ltr" className="inline-block">
                  {formatJalaliDate(person.birthDate)}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="همراه"
            value={
              person.mobile ? (
                <span dir="ltr" className="inline-block">
                  {person.mobile}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="تلفن ثابت"
            value={
              person.phone ? (
                <span dir="ltr" className="inline-block">
                  {person.phone}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="ایمیل"
            value={
              person.email ? (
                <span dir="ltr" className="inline-block">
                  {person.email}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="کد پستی"
            value={
              person.postalCode ? (
                <span dir="ltr" className="inline-block">
                  {person.postalCode}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="تاریخ استخدام"
            value={
              person.hireDate ? (
                <span dir="ltr" className="inline-block">
                  {formatJalaliDate(person.hireDate)}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="تاریخ بازنشستگی"
            value={
              person.retirementDate ? (
                <span dir="ltr" className="inline-block">
                  {formatJalaliDate(person.retirementDate)}
                </span>
              ) : (
                "—"
              )
            }
          />
          <MetaItem
            label="واحد مقصد مأموریت"
            value={person.destinationOrgUnit ?? "—"}
          />
          <MetaItem label="نوع استخدام" value={person.employmentType ?? "—"} />
          <MetaItem
            label="سابقه خدمت"
            value={formatServiceDuration(
              person.serviceYears,
              person.serviceMonths,
              person.serviceDays
            )}
          />
          <MetaItem label="مدرک" value={person.degree ?? "—"} />
          <MetaItem label="رشته تحصیلی" value={person.studyField ?? "—"} />
          <MetaItem label="سمت اصلی" value={person.primaryPositionTitle ?? "—"} />
          <MetaItem
            label="موظفی پیش‌فرض"
            value={
              person.defaultObligatedHours
                ? hoursFa(Number(person.defaultObligatedHours))
                : "—"
            }
          />
          <MetaItem
            label="رشته اصلی"
            value={person.primaryDisciplineName ?? "—"}
          />
          <MetaItem
            label="رشته فعلی"
            value={person.currentDisciplineName ?? "—"}
          />
          {person.address ? (
            <div className="space-y-0.5 sm:col-span-2 lg:col-span-2">
              <dt className="text-[11px] text-slate-500">نشانی</dt>
              <dd className="text-sm text-slate-700">{person.address}</dd>
            </div>
          ) : null}
        </dl>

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

        {person.qualifiedDisciplines.length > 0 ? (
          <div className="mt-4 space-y-1 border-t border-slate-100 pt-3">
            <p className="text-[11px] text-slate-500">رشته‌های دارای صلاحیت</p>
            <div className="flex flex-wrap gap-1.5">
              {person.qualifiedDisciplines.map((discipline) => (
                <span
                  key={discipline.id}
                  className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-200/70"
                >
                  {discipline.name}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <footer className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-500">
          ثبت: {person.createdByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(person.createdAt)}</span>
          {" · "}آخرین ویرایش: {person.updatedByName ?? "سیستم"} ·{" "}
          <span dir="ltr">{formatJalaliDate(person.updatedAt)}</span>
        </footer>
      </section>

      <section aria-label="موظفی سالانه" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <GraduationCap className="h-4 w-4 text-sky-700" aria-hidden="true" />
            موظفی سالانه مؤثر
          </h2>
          {canEdit && currentYear ? (
            <YearlyProfileForm
              personnelId={person.id}
              years={years}
              defaultYearId={currentYear.id}
              reductionReasons={reductionReasons}
            />
          ) : null}
        </div>

        <div className="glass-panel rounded-2xl p-4">
          {person.yearlyProfiles.length === 0 ? (
            <p className="text-sm text-slate-500">
              موظفی سالانه‌ای ثبت نشده است؛ موظفی پیش‌فرض پرونده اعمال می‌شود.
            </p>
          ) : (
            <ul className="space-y-2">
              {person.yearlyProfiles.map((profile) => (
                <li
                  key={profile.id}
                  className="glass-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-1 text-slate-700">
                    <span dir="ltr" className="inline-block font-medium">
                      {profile.academicYearCode}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {profile.academicYearTitle}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {profile.reductionReason ? (
                      <span className="text-[11px] text-slate-500">
                        {profile.reductionReason}
                      </span>
                    ) : null}
                    <span className="font-semibold text-slate-900">
                      {hoursFa(Number(profile.obligatedHoursTarget))}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="ابلاغ‌ها" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <ClipboardList className="h-4 w-4 text-sky-700" aria-hidden="true" />
            ابلاغ‌ها
            <span className="text-[11px] font-normal text-slate-500">
              {numberFa.format(person.assignments.length)} ردیف
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] text-slate-500">
              جمع فعال: موظف {hoursFa(activeHours.obligated)} · غیرموظف{" "}
              {hoursFa(activeHours.nonObligated)}
              {draftHours.obligated + draftHours.nonObligated > 0 ? (
                <span className="ms-2 inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200/70">
                  پیش‌نویس: {hoursFa(draftHours.obligated + draftHours.nonObligated)}
                </span>
              ) : null}
            </p>
            {canEdit && currentYear && orgUnitOptions.length > 0 ? (
              <AssignmentRowsForm
                personnelId={person.id}
                academicYearId={currentYear.id}
                orgUnits={orgUnitOptions}
                positions={positions}
                disciplines={disciplines}
              />
            ) : null}
          </div>
        </div>

        <ResponsiveDataView
          columns={assignmentColumns}
          rows={person.assignments}
          cardListLabel="ابلاغ‌های پرسنل"
          getRowKey={(row) => row.id}
          emptyState="هنوز ابلاغی برای این فرد ثبت نشده است."
          renderCard={(row) => (
            <article className="glass-panel space-y-2 rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {row.positionTitle ??
                      ROLE_TYPE_LABELS[row.roleType] ??
                      row.roleType}
                  </p>
                  <p className="text-[11px] text-slate-500">{row.orgUnitName}</p>
                </div>
                <AssignmentStatusBadge status={row.status} />
              </div>
              <p className="text-xs text-slate-600">
                <span dir="ltr" className="inline-block">
                  {row.academicYearCode}
                </span>
                {" · "}
                رشته: {row.disciplineName ?? "بدون رشته"}
              </p>
              <p className="text-[11px] text-slate-600">
                موظف {hoursFa(Number(row.obligatedHours))} · غیرموظف{" "}
                {hoursFa(Number(row.nonObligatedHours))}
              </p>
              {canEdit ? (
                <div className="flex items-center gap-3 border-t border-slate-100 pt-2">
                  {orgUnitOptions.length > 0 ? (
                    <EditAssignmentDialog
                      personnelId={person.id}
                      assignment={row}
                      orgUnits={orgUnitOptions}
                      positions={positions}
                      disciplines={disciplines}
                    />
                  ) : null}
                  <DeleteAssignmentButton
                    assignmentId={row.id}
                    personnelId={person.id}
                  />
                </div>
              ) : null}
            </article>
          )}
        />

        {canEdit && currentYear && orgUnitOptions.length === 0 ? (
          <p className="glass-panel rounded-2xl border-dashed p-4 text-center text-xs text-slate-500">
            <UserRound className="mx-auto mb-1 h-4 w-4" aria-hidden="true" />
            برای ثبت ابلاغ، ابتدا باید واحدی سازمانی وجود داشته باشد و به
            فهرست واحدها دسترسی داشته باشید.
          </p>
        ) : null}
      </section>
    </main>
  );
}
