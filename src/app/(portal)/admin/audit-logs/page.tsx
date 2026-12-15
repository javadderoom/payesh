import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { Pagination } from "@/components/ui/pagination";
import { queryAuditLogs, type AuditLogRow } from "@/core/audit/audit-service";
import { parseJalaliDate } from "@/core/jalali";
import { requirePageUser } from "../../access";
import { AdminNav } from "../admin-nav";
import { AUDIT_MODULES } from "./audit-modules";
import { AuditFilters } from "./filters";

const numberFa = new Intl.NumberFormat("fa-IR");
const PAGE_SIZE = 25;

// Iran has no DST since 2022, so a fixed +03:30 turns a Tehran calendar day
// into the UTC instants used by `audit_logs.created_at`.
const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const timestampFa = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  dateStyle: "short",
  timeStyle: "short",
});

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseDateParam(raw: string): Date | null {
  if (!raw) return null;
  try {
    return parseJalaliDate(raw);
  } catch {
    return null;
  }
}

function auditHref({
  module,
  action,
  from,
  to,
  page,
}: {
  module: string;
  action: string;
  from: string;
  to: string;
  page: number;
}): string {
  const query = new URLSearchParams();
  if (module) query.set("module", module);
  if (action) query.set("action", action);
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/admin/audit-logs?${suffix}` : "/admin/audit-logs";
}

function moduleLabel(module: string): string {
  return (
    AUDIT_MODULES.find((item) => item.value === module)?.label ?? module
  );
}

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePageUser("admin:view_audit_logs");

  const params = await searchParams;
  const module = first(params.module);
  const action = first(params.action).trim();
  const fromRaw = first(params.from);
  const toRaw = first(params.to);
  const page = Math.max(1, Number(first(params.page)) || 1);

  const fromDay = parseDateParam(fromRaw);
  const toDay = parseDateParam(toRaw);
  const from = fromDay
    ? new Date(fromDay.getTime() - TEHRAN_OFFSET_MS)
    : undefined;
  const to = toDay
    ? new Date(toDay.getTime() + DAY_MS - TEHRAN_OFFSET_MS - 1)
    : undefined;

  const data = await queryAuditLogs(user, {
    module: module || undefined,
    action: action || undefined,
    from,
    to,
    page,
    pageSize: PAGE_SIZE,
  });
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const columns: DataColumn<AuditLogRow>[] = [
    {
      key: "createdAt",
      header: "زمان",
      render: (row) => (
        <span dir="ltr" className="inline-block whitespace-nowrap text-slate-600">
          {timestampFa.format(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "کاربر",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">
            {row.actorName ?? "سیستم"}
          </p>
          {row.actorUsername ? (
            <p dir="ltr" className="text-right text-[11px] text-slate-500">
              {row.actorUsername}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "module",
      header: "ماژول",
      render: (row) => moduleLabel(row.module),
    },
    {
      key: "action",
      header: "عملیات",
      render: (row) => (
        <span dir="ltr" className="inline-block text-[12px] text-slate-700">
          {row.action}
        </span>
      ),
    },
    {
      key: "ipAddress",
      header: "IP",
      render: (row) => (
        <span dir="ltr" className="inline-block text-[11px] text-slate-500">
          {row.ipAddress ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <main className="space-y-4">
      <header className="space-y-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">مدیریت سامانه</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(data.total)} رویداد ممیزی
            {module || action || fromRaw || toRaw ? " مطابق فیلتر" : " ثبت‌شده"}
          </p>
        </div>
        <AdminNav />
      </header>

      <div className="grid gap-4 lg:grid-cols-[260px_1fr] lg:items-start">
        <AuditFilters
          module={module}
          action={action}
          from={fromDay}
          to={toDay}
        />

        <section aria-label="رویدادهای ممیزی" className="min-w-0 space-y-3">
          <ResponsiveDataView
            columns={columns}
            rows={data.items}
            cardListLabel="رویدادهای ممیزی"
            getRowKey={(row) => row.id}
            emptyState="رویدادی مطابق فیلترها پیدا نشد."
            renderCard={(row) => (
              <article className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {row.actorName ?? "سیستم"}
                  </p>
                  <span dir="ltr" className="inline-block text-[11px] text-slate-500">
                    {timestampFa.format(row.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {moduleLabel(row.module)} ·{" "}
                  <span dir="ltr" className="inline-block">
                    {row.action}
                  </span>
                </p>
                {row.ipAddress ? (
                  <p dir="ltr" className="text-right text-[11px] text-slate-400">
                    {row.ipAddress}
                  </p>
                ) : null}
              </article>
            )}
          />

          <Pagination
            page={page}
            totalPages={totalPages}
            hrefForPage={(target) =>
              auditHref({
                module,
                action,
                from: fromRaw,
                to: toRaw,
                page: target,
              })
            }
          />
        </section>
      </div>
    </main>
  );
}
