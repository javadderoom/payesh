import Link from "next/link";
import { Upload, UserPlus } from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  Pagination,
} from "@/components/ui/pagination";
import { parsePageSize } from "@/components/ui/pagination-utils";
import { hasPermission } from "@/core/rbac/permissions";
import {
  buildCatalogLabelMap,
  DEFAULT_STAFF_CATEGORY_LABELS,
} from "@/modules/catalogs/categories";
import {
  listCatalogOptionsByCategories,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { listPersonnel } from "@/modules/personnel/personnel-service";
import { requirePageUser } from "../access";
import { PersonnelFilters } from "./filters";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;
type PersonnelRow = Awaited<ReturnType<typeof listPersonnel>>["items"][number];

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function StaffCategoryBadge({
  category,
  labels,
}: {
  category: string | null | undefined;
  labels: Record<string, string>;
}) {
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/70">
      {labels[category ?? ""] ?? "نامشخص"}
    </span>
  );
}

function fullName(row: PersonnelRow): string {
  return [row.firstName, row.lastName].filter(Boolean).join(" ") || "بدون نام";
}

function hoursLabel(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return `${numberFa.format(Number(value))} ساعت`;
}

export default async function PersonnelPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("personnel:view");

  const params = await searchParams;
  const search = first(params.search).trim();
  const rawStaffCategory = first(params.staffCategory);
  const staffCategory = (
    ["school_staff", "admin_staff", "both"] as const
  ).includes(rawStaffCategory as "school_staff")
    ? (rawStaffCategory as "school_staff" | "admin_staff" | "both")
    : "";
  const disciplineId = first(params.disciplineId);
  const page = Math.max(1, Number(first(params.page)) || 1);
  const pageSize = parsePageSize(
    first(params.pageSize),
    DEFAULT_PAGE_SIZE_OPTIONS,
    PAGE_SIZE
  );

  const [data, disciplines, catalogOptions] = await Promise.all([
    listPersonnel(user, {
      search: search || undefined,
      staffCategory: staffCategory || undefined,
      disciplineId: disciplineId || undefined,
      page,
      pageSize,
    }),
    listTeachingDisciplines(user),
    listCatalogOptionsByCategories(user, ["staff_category"]),
  ]);
  const rows = data.items as PersonnelRow[];
  const staffCategoryLabels = buildCatalogLabelMap(
    catalogOptions.staff_category,
    DEFAULT_STAFF_CATEGORY_LABELS
  );
  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  const canEdit = hasPermission(user, "personnel:edit");

  const columns: DataColumn<PersonnelRow>[] = [
    {
      key: "fullName",
      header: "نام و نام خانوادگی",
      render: (row) => (
        <Link
          href={`/personnel/${row.id}`}
          className="font-medium text-sky-800 hover:underline"
        >
          {fullName(row)}
        </Link>
      ),
    },
    {
      key: "nationalCode",
      header: "کد ملی",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-700">
          {row.nationalCode ?? "—"}
        </span>
      ),
    },
    {
      key: "personnelCode",
      header: "شماره پرسنلی",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.personnelCode ?? "—"}
        </span>
      ),
    },
    {
      key: "staffCategory",
      header: "نوع کادر",
      render: (row) => (
        <StaffCategoryBadge
          category={row.staffCategory}
          labels={staffCategoryLabels}
        />
      ),
    },
    {
      key: "employmentStatus",
      header: "وضعیت اشتغال",
      render: (row) => row.employmentStatus ?? "—",
    },
    {
      key: "mobile",
      header: "همراه",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.mobile ?? "—"}
        </span>
      ),
    },
    {
      key: "defaultObligatedHours",
      header: "موظفی پیش‌فرض",
      render: (row) => hoursLabel(row.defaultObligatedHours),
    },
  ];

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">پرسنل</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(data.total)} پرونده
            {search || staffCategory || disciplineId
              ? " مطابق فیلتر"
              : " ثبت‌شده"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PersonnelFilters
            search={search}
            staffCategory={staffCategory}
            disciplineId={disciplineId}
            disciplines={disciplines}
            staffCategories={catalogOptions.staff_category}
          />
          {canEdit ? (
            <>
              <Link
                href="/personnel/import"
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/70 bg-sky-50/80 px-3.5 py-2 text-xs font-medium text-sky-800 transition-colors hover:bg-sky-100"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                ورود گروهی
              </Link>
              <Link
                href="/personnel/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-sky-700"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                ثبت پرسنل جدید
              </Link>
            </>
          ) : null}
        </div>
      </header>

      <section aria-label="فهرست پرسنل" className="min-w-0 space-y-3">
        <ResponsiveDataView
          columns={columns}
          rows={rows}
          cardListLabel="پرونده‌های پرسنلی"
          getRowKey={(row) => row.id}
          emptyState="پرونده‌ای مطابق فیلترها پیدا نشد."
          renderCard={(row) => (
            <Link
              href={`/personnel/${row.id}`}
              className="glass-panel block rounded-2xl p-4 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-900">{fullName(row)}</p>
                <StaffCategoryBadge
                  category={row.staffCategory}
                  labels={staffCategoryLabels}
                />
              </div>
              <p dir="ltr" className="mt-1 text-right text-xs text-slate-500">
                {row.nationalCode ?? "—"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                <span>{row.employmentStatus ?? "وضعیت نامشخص"}</span>
                {row.mobile ? (
                  <span dir="ltr" className="inline-block">
                    {row.mobile}
                  </span>
                ) : null}
                <span>موظفی: {hoursLabel(row.defaultObligatedHours)}</span>
              </div>
            </Link>
          )}
        />

        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={data.total}
          pageSize={pageSize}
          defaultPageSize={PAGE_SIZE}
          basePath="/personnel"
          query={{
            search,
            staffCategory,
            disciplineId,
          }}
        />
      </section>
    </main>
  );
}
