import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { listOrgUnits } from "@/modules/org-units/service";
import { requirePageUser } from "../access";
import { OrgUnitFilters } from "./filters";

const numberFa = new Intl.NumberFormat("fa-IR");
const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;
type OrgUnitRow = Awaited<ReturnType<typeof listOrgUnits>>["items"][number];

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function unitTypeLabel(type: string | null | undefined): string {
  if (type === "school") return "مدرسه";
  if (type === "admin_unit") return "واحد اداری";
  return "نامشخص";
}

function UnitTypeBadge({ type }: { type: string | null | undefined }) {
  const school = type === "school";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        school
          ? "bg-sky-50 text-sky-700 ring-sky-200/70"
          : "bg-indigo-50 text-indigo-700 ring-indigo-200/70"
      }`}
    >
      {unitTypeLabel(type)}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
          : "bg-slate-100 text-slate-500 ring-slate-200"
      }`}
    >
      {active ? "فعال" : "غیرفعال"}
    </span>
  );
}

function orgUnitsHref({
  search,
  unitType,
  page,
}: {
  search: string;
  unitType: string;
  page: number;
}): string {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (unitType) query.set("unitType", unitType);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/org-units?${suffix}` : "/org-units";
}

function Pager({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 text-xs font-medium text-slate-400">
      {children}
      {label}
    </span>
  );
}

export default async function OrgUnitsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("org_units:view");

  const params = await searchParams;
  const search = first(params.search).trim();
  const rawUnitType = first(params.unitType);
  const unitType =
    rawUnitType === "school" || rawUnitType === "admin_unit"
      ? rawUnitType
      : "";
  const page = Math.max(1, Number(first(params.page)) || 1);

  const data = await listOrgUnits(user, {
    search: search || undefined,
    unitType: unitType || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const rows = data.items as OrgUnitRow[];
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const columns: DataColumn<OrgUnitRow>[] = [
    {
      key: "unitCode",
      header: "کد واحد",
      render: (row) => (
        <span dir="ltr" className="inline-block font-medium text-slate-800">
          {row.unitCode ?? "—"}
        </span>
      ),
    },
    {
      key: "name",
      header: "نام واحد",
      render: (row) => (
        <Link
          href={`/org-units/${row.id}`}
          className="font-medium text-sky-800 hover:underline"
        >
          {row.name ?? "بدون نام"}
        </Link>
      ),
    },
    {
      key: "unitType",
      header: "نوع",
      render: (row) => <UnitTypeBadge type={row.unitType} />,
    },
    {
      key: "educationLevel",
      header: "دوره تحصیلی",
      render: (row) => row.educationLevel ?? "—",
    },
    {
      key: "studentCount",
      header: "دانش‌آموزان",
      render: (row) =>
        typeof row.studentCount === "number"
          ? numberFa.format(row.studentCount)
          : "—",
    },
    {
      key: "isActive",
      header: "وضعیت",
      render: (row) => <StatusBadge active={row.isActive !== false} />,
    },
  ];

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">واحدهای سازمانی</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(data.total)} واحد
            {search || unitType ? " مطابق فیلتر" : " ثبت‌شده"}
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[260px_1fr] lg:items-start">
        <OrgUnitFilters search={search} unitType={unitType} />

        <section aria-label="فهرست واحدها" className="space-y-3">
          <ResponsiveDataView
            columns={columns}
            rows={rows}
            cardListLabel="واحدهای سازمانی"
            getRowKey={(row) => row.id}
            emptyState="واحدی مطابق فیلترها پیدا نشد."
            renderCard={(row) => (
              <Link
                href={`/org-units/${row.id}`}
                className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {row.name ?? "بدون نام"}
                  </p>
                  <UnitTypeBadge type={row.unitType} />
                </div>
                <p dir="ltr" className="mt-1 text-right text-xs text-slate-500">
                  {row.unitCode ?? "—"}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  {row.educationLevel ? (
                    <span>دوره: {row.educationLevel}</span>
                  ) : null}
                  {typeof row.studentCount === "number" ? (
                    <span>دانش‌آموز: {numberFa.format(row.studentCount)}</span>
                  ) : null}
                  <StatusBadge active={row.isActive !== false} />
                </div>
              </Link>
            )}
          />

          {totalPages > 1 ? (
            <nav
              aria-label="صفحه‌بندی"
              className="flex items-center justify-between gap-2 text-xs text-slate-600"
            >
              <span>
                صفحه {numberFa.format(page)} از {numberFa.format(totalPages)}
              </span>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Link
                    href={orgUnitsHref({ search, unitType, page: page - 1 })}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-white px-3 font-medium text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    قبلی
                  </Link>
                ) : (
                  <Pager label="قبلی">
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Pager>
                )}
                {page < totalPages ? (
                  <Link
                    href={orgUnitsHref({ search, unitType, page: page + 1 })}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-white px-3 font-medium text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                  >
                    بعدی
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <Pager label="بعدی">
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Pager>
                )}
              </div>
            </nav>
          ) : null}
        </section>
      </div>
    </main>
  );
}
