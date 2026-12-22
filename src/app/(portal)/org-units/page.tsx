import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Pagination } from "@/components/ui/pagination";
import { hasPermission } from "@/core/rbac/permissions";
import {
  listOrgUnitEducationLevels,
  listOrgUnits,
} from "@/modules/org-units/service";
import { requirePageUser } from "../access";
import { StatusBadge, UnitTypeBadge } from "./badges";
import { OrgUnitFilters } from "./filters";

const numberFa = new Intl.NumberFormat("fa-IR");
const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;
type OrgUnitRow = Awaited<ReturnType<typeof listOrgUnits>>["items"][number];
type StatusFilter = "active" | "inactive" | "all";

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseStatus(raw: string): StatusFilter {
  if (raw === "inactive" || raw === "all") return raw;
  return "active";
}

function orgUnitsHref({
  search,
  unitType,
  status,
  educationLevel,
  governanceType,
  page,
}: {
  search: string;
  unitType: string;
  status: StatusFilter;
  educationLevel: string;
  governanceType: string;
  page: number;
}): string {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (unitType) query.set("unitType", unitType);
  if (status !== "active") query.set("status", status);
  if (educationLevel) query.set("educationLevel", educationLevel);
  if (governanceType) query.set("governanceType", governanceType);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/org-units?${suffix}` : "/org-units";
}

export default async function OrgUnitsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("org_units:view");
  const canEdit = hasPermission(user, "org_units:edit");

  const params = await searchParams;
  const search = first(params.search).trim();
  const rawUnitType = first(params.unitType);
  const unitType =
    rawUnitType === "school" || rawUnitType === "admin_unit"
      ? rawUnitType
      : "";
  const status = parseStatus(first(params.status));
  const educationLevel = first(params.educationLevel).trim();
  const governanceType = first(params.governanceType).trim();
  const page = Math.max(1, Number(first(params.page)) || 1);

  const isActive =
    status === "active" ? true : status === "inactive" ? false : undefined;

  const [data, educationLevels] = await Promise.all([
    listOrgUnits(user, {
      search: search || undefined,
      unitType: unitType || undefined,
      educationLevel: educationLevel || undefined,
      governanceType: governanceType || undefined,
      isActive,
      page,
      pageSize: PAGE_SIZE,
    }),
    listOrgUnitEducationLevels(user),
  ]);
  const rows = data.items as OrgUnitRow[];
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const hasActiveFilter = Boolean(
    search || unitType || educationLevel || governanceType || status !== "active"
  );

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
        <div className="space-y-0.5">
          <Link
            href={`/org-units/${row.id}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {row.name ?? "بدون نام"}
          </Link>
          {row.unitSubtype && row.unitSubtype !== "مدرسه" ? (
            <p className="text-[11px] text-slate-500">{row.unitSubtype}</p>
          ) : null}
        </div>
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
      key: "governanceType",
      header: "اداره",
      render: (row) => row.governanceType ?? "—",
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
            {hasActiveFilter ? " مطابق فیلتر" : " فعال"}
          </p>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/org-units/import"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:bg-white"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              ورود گروهی
            </Link>
            <Link
              href="/org-units/new"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-[13px] font-medium text-white shadow-sm transition-colors hover:bg-sky-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              ثبت واحد جدید
            </Link>
          </div>
        ) : null}
      </header>

      <div className="grid gap-4 lg:grid-cols-[260px_1fr] lg:items-start">
        <OrgUnitFilters
          search={search}
          unitType={unitType}
          status={status}
          educationLevel={educationLevel}
          governanceType={governanceType}
          educationLevels={educationLevels}
        />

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
                className="glass-panel block rounded-2xl p-4 transition-shadow hover:shadow-md"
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
                  {row.governanceType ? <span>{row.governanceType}</span> : null}
                  {typeof row.studentCount === "number" ? (
                    <span>دانش‌آموز: {numberFa.format(row.studentCount)}</span>
                  ) : null}
                  <StatusBadge active={row.isActive !== false} />
                </div>
              </Link>
            )}
          />

          <Pagination
            page={page}
            totalPages={totalPages}
            hrefForPage={(target) =>
              orgUnitsHref({
                search,
                unitType,
                status,
                educationLevel,
                governanceType,
                page: target,
              })
            }
          />
        </section>
      </div>
    </main>
  );
}
