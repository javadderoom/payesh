import Link from "next/link";
import { Plus, Upload } from "lucide-react";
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
  DEFAULT_UNIT_TYPE_LABELS,
} from "@/modules/catalogs/categories";
import { listCatalogOptionsByCategories } from "@/modules/catalogs/service";
import {
  listOrgUnitEducationLevels,
  listOrgUnits,
  type OrgUnitPoolFilter,
} from "@/modules/org-units/service";
import { requirePageUser } from "../access";
import { StatusBadge, UnitTypeBadge } from "./badges";
import { OrgUnitFilters } from "./filters";
import { RestoreOrgUnitButton } from "./restore-unit-button";

const numberFa = new Intl.NumberFormat("fa-IR");
const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;
type OrgUnitRow = Awaited<ReturnType<typeof listOrgUnits>>["items"][number];
type StatusFilter = "active" | "inactive" | "all" | "archived";

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseStatus(raw: string): StatusFilter {
  if (raw === "inactive" || raw === "all" || raw === "archived") return raw;
  return "active";
}

function parsePoolMode(raw: string): OrgUnitPoolFilter {
  if (
    raw === "manual_pool" ||
    raw === "manual_non_pool" ||
    raw === "auto"
  ) {
    return raw;
  }
  return "all";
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
  const annexStatus = first(params.annexStatus).trim();
  const poolMode = parsePoolMode(first(params.poolMode));
  const page = Math.max(1, Number(first(params.page)) || 1);
  const pageSize = parsePageSize(
    first(params.pageSize),
    DEFAULT_PAGE_SIZE_OPTIONS,
    PAGE_SIZE
  );

  const isActive =
    status === "active" ? true : status === "inactive" ? false : undefined;
  const onlyDeleted = status === "archived";

  const [data, educationLevels, catalogOptions] = await Promise.all([
    listOrgUnits(user, {
      search: search || undefined,
      unitType: unitType || undefined,
      educationLevel: educationLevel || undefined,
      governanceType: governanceType || undefined,
      annexStatus: annexStatus || undefined,
      poolMode: poolMode !== "all" ? poolMode : undefined,
      isActive,
      onlyDeleted: onlyDeleted || undefined,
      page,
      pageSize,
    }),
    listOrgUnitEducationLevels(user),
    listCatalogOptionsByCategories(user, [
      "unit_type",
      "governance_type",
      "education_level",
      "annex_status",
    ]),
  ]);
  const rows = data.items as OrgUnitRow[];
  const unitTypeLabels = buildCatalogLabelMap(
    catalogOptions.unit_type,
    DEFAULT_UNIT_TYPE_LABELS
  );
  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  const hasActiveFilter = Boolean(
    search ||
      unitType ||
      educationLevel ||
      governanceType ||
      annexStatus ||
      poolMode !== "all" ||
      status !== "active"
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
          {row.isPoolUnit === true ? (
            <span className="inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200/70">
              استخر دستی
            </span>
          ) : row.isPoolUnit === false ? (
            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200/70">
              غیراستخر دستی
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "unitType",
      header: "نوع",
      render: (row) => <UnitTypeBadge type={row.unitType} labels={unitTypeLabels} />,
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
      render: (row) =>
        onlyDeleted ? (
          <span className="inline-flex items-center gap-2">
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/70">
              بایگانی‌شده
            </span>
            {canEdit ? <RestoreOrgUnitButton orgUnitId={row.id} /> : null}
          </span>
        ) : (
          <StatusBadge active={row.isActive !== false} />
        ),
    },
  ];

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">واحدهای سازمانی</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(data.total)} واحد
            {hasActiveFilter ? " مطابق فیلتر" : " فعال"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OrgUnitFilters
            search={search}
            unitType={unitType}
            status={status}
            educationLevel={educationLevel}
            governanceType={governanceType}
            annexStatus={annexStatus}
            poolMode={poolMode}
            educationLevels={educationLevels}
            options={{
              unitTypes: catalogOptions.unit_type,
              governanceTypes: catalogOptions.governance_type,
              educationLevels: catalogOptions.education_level,
              annexStatuses: catalogOptions.annex_status,
            }}
          />
          {canEdit ? (
            <>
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
            </>
          ) : null}
        </div>
      </header>

      <section aria-label="فهرست واحدها" className="min-w-0 space-y-3">
        <ResponsiveDataView
          columns={columns}
          rows={rows}
          cardListLabel="واحدهای سازمانی"
          getRowKey={(row) => row.id}
          emptyState="واحدی مطابق فیلترها پیدا نشد."
          renderCard={(row) =>
            onlyDeleted ? (
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {row.name ?? "بدون نام"}
                  </p>
                  <UnitTypeBadge type={row.unitType} labels={unitTypeLabels} />
                </div>
                <p dir="ltr" className="w-fit text-xs text-slate-500">
                  {row.unitCode ?? "—"}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200/80">
                    بایگانی‌شده
                  </span>
                  {canEdit ? <RestoreOrgUnitButton orgUnitId={row.id} /> : null}
                </div>
              </article>
            ) : (
              <Link
                href={`/org-units/${row.id}`}
                className="glass-panel block rounded-2xl p-4 transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {row.name ?? "بدون نام"}
                  </p>
                  <UnitTypeBadge type={row.unitType} labels={unitTypeLabels} />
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
                  {row.isPoolUnit === true ? (
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200/70">
                      استخر دستی
                    </span>
                  ) : null}
                  <StatusBadge active={row.isActive !== false} />
                </div>
              </Link>
            )
          }
        />

        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={data.total}
          pageSize={pageSize}
          defaultPageSize={PAGE_SIZE}
          basePath="/org-units"
          query={{
            search,
            unitType,
            status: status !== "active" ? status : "",
            educationLevel,
            governanceType,
            annexStatus,
            poolMode: poolMode !== "all" ? poolMode : "",
          }}
        />
      </section>
    </main>
  );
}
