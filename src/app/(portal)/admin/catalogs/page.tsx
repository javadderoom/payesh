import type { ReactNode } from "react";
import { CalendarDays, FolderCog, GraduationCap } from "lucide-react";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import {
  listAcademicYears,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { requirePageUser } from "../../access";
import { AdminNav } from "../admin-nav";
import { SetCurrentYearButton } from "./set-current-year-button";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });

function SectionCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function AdminCatalogsPage() {
  const user = await requirePageUser("admin:manage_catalogs");

  const [years, positions, disciplines] = await Promise.all([
    listAcademicYears(user),
    listPositions(user, true),
    listTeachingDisciplines(user, true),
  ]);

  return (
    <main className="space-y-4">
      <header className="space-y-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">مدیریت سامانه</h1>
          <p className="text-xs text-slate-500">
            کاتالوگ‌های پایه: سال تحصیلی، سمت‌ها و رشته‌های تدریس
          </p>
        </div>
        <AdminNav />
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SectionCard
          title="سال‌های تحصیلی"
          icon={<CalendarDays className="h-4 w-4 text-sky-700" aria-hidden="true" />}
        >
          <ul className="space-y-2">
            {years.map((year) => (
              <li
                key={year.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200/60"
              >
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1 font-medium text-slate-800">
                    <span dir="ltr" className="inline-block">
                      {year.code}
                    </span>
                    {year.isCurrent ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
                        جاری
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-slate-500">{year.title}</p>
                </div>
                {year.isCurrent ? null : (
                  <SetCurrentYearButton academicYearId={year.id} />
                )}
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard
          title="سمت‌ها"
          icon={<FolderCog className="h-4 w-4 text-sky-700" aria-hidden="true" />}
        >
          <ul className="space-y-2">
            {positions.map((position) => (
              <li
                key={position.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200/60"
              >
                <div className="space-y-0.5">
                  <p className="font-medium text-slate-800">{position.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {ROLE_TYPE_LABELS[position.roleType] ?? position.roleType}
                    {position.isActive ? "" : " · غیرفعال"}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-slate-600">
                  موظفی: {numberFa.format(Number(position.defaultObligatedHours))} ساعت
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard
          title="رشته‌های تدریس"
          icon={<GraduationCap className="h-4 w-4 text-sky-700" aria-hidden="true" />}
        >
          <ul className="space-y-2">
            {disciplines.map((discipline) => (
              <li
                key={discipline.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200/60"
              >
                <span className="font-medium text-slate-800">
                  {discipline.name}
                </span>
                <span dir="ltr" className="inline-block text-[11px] text-slate-500">
                  {discipline.code}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </main>
  );
}
