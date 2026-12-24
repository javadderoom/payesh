import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Scale,
  TrendingUp,
  Users,
} from "lucide-react";
import { Glass } from "glisse";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  buildCatalogLabelMap,
  DEFAULT_UNIT_TYPE_LABELS,
} from "@/modules/catalogs/categories";
import { listCatalogOptionsByCategories } from "@/modules/catalogs/service";
import { getDashboardStats } from "@/modules/reporting/dashboard-stats";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;
const signedHoursFa = (value: number) => {
  const formatted = numberFa.format(Math.abs(value));
  if (value > 0) return `+${formatted} ساعت`;
  if (value < 0) return `−${formatted} ساعت`;
  return "۰ ساعت";
};

const glassCard =
  "rounded-2xl border border-white/60 p-4 sm:p-5";
const glassShadow = {
  boxShadow:
    "inset 0 1px 0 rgba(255,255,255,0.9), 0 18px 40px -32px rgba(2,32,71,0.45)",
} as const;

function KpiCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <Glass className={glassCard} style={glassShadow}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
          {icon}
        </span>
      </div>
      {hint ? (
        <p className="mt-2 text-[11px] leading-5 text-slate-500">{hint}</p>
      ) : null}
    </Glass>
  );
}

function BalanceItem({
  label,
  value,
  tone = "default",
  ltr = false,
}: {
  label: string;
  value: string;
  tone?: "default" | "shortage" | "surplus";
  ltr?: boolean;
}) {
  const valueClass =
    tone === "shortage"
      ? "text-amber-800"
      : tone === "surplus"
        ? "text-sky-800"
        : "text-slate-900";
  return (
    <div className="rounded-xl bg-white/50 px-3 py-2 ring-1 ring-white/70">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd
        dir={ltr ? "ltr" : undefined}
        className={`mt-0.5 text-sm font-semibold ${ltr ? "w-fit" : ""} ${valueClass}`}
      >
        {value}
      </dd>
    </div>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const stats = await getDashboardStats(user);
  const unitTypeLabels = stats.orgUnits
    ? buildCatalogLabelMap(
        (await listCatalogOptionsByCategories(user, ["unit_type"])).unit_type,
        DEFAULT_UNIT_TYPE_LABELS
      )
    : DEFAULT_UNIT_TYPE_LABELS;
  const hasAnyBlock =
    stats.orgUnits !== null ||
    stats.personnelTotal !== null ||
    stats.activeAssignments !== null ||
    stats.staffing !== null;

  const staffing = stats.staffing;
  const isStaffingEmpty =
    staffing !== null &&
    staffing.requiredHours === 0 &&
    staffing.assignedHours === 0;

  return (
    <main className="space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">داشبورد مدیریت</h1>
        <p className="text-xs text-slate-500">
          نگاه کلی به واحدها، پرسنل و تراز ساعتی
          {stats.academicYearCode
            ? (
                <>
                  {" "}
                  در سال تحصیلی{" "}
                  <span dir="ltr" className="inline-block font-medium">
                    {stats.academicYearCode}
                  </span>
                </>
              )
            : ""}
        </p>
      </header>

      {!hasAnyBlock ? (
        <Glass className={glassCard} style={glassShadow}>
          <p className="text-sm text-slate-600">
            برای مشاهده شاخص‌ها به مجوز دسترسی نیاز است. با مدیر سامانه تماس
            بگیرید.
          </p>
        </Glass>
      ) : (
        <>
          <section
            aria-label="شاخص‌های اصلی"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            {stats.orgUnits ? (
              <KpiCard
                label="واحدهای سازمانی"
                value={numberFa.format(stats.orgUnits.total)}
                hint={
                  stats.orgUnits.total === 0
                    ? "هنوز واحدی ثبت نشده است"
                    : `${numberFa.format(stats.orgUnits.schools)} ${unitTypeLabels.school ?? "مدرسه"} و ${numberFa.format(stats.orgUnits.adminUnits)} ${unitTypeLabels.admin_unit ?? "واحد اداری"}`
                }
                icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}

            {stats.personnelTotal !== null ? (
              <KpiCard
                label="پرسنل"
                value={numberFa.format(stats.personnelTotal)}
                hint="پرونده فعال"
                icon={<Users className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}

            {stats.activeAssignments !== null ? (
              <KpiCard
                label="ابلاغ‌های فعال"
                value={numberFa.format(stats.activeAssignments)}
                hint="در سال تحصیلی جاری"
                icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}

            {staffing ? (
              <KpiCard
                label="کسری ساعتی مدارس"
                value={hoursFa(staffing.schools.shortageHours)}
                hint={
                  staffing.schools.surplusHours > 0
                    ? `تراز خالص مدارس: ${signedHoursFa(staffing.schools.netHours)}`
                    : "جمع کمبود مدارس در برابر ابلاغ‌ها"
                }
                icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}
          </section>

          {staffing ? (
            <section aria-label="تراز ساعتی">
              <Glass className={`${glassCard} space-y-4`} style={glassShadow}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-sky-700" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-800">
                      تراز ساعتی سال تحصیلی جاری
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600">
                    تراز خالص کل منطقه:{" "}
                    <span dir="ltr" className="inline-block font-semibold text-slate-900">
                      {signedHoursFa(staffing.netHours)}
                    </span>
                  </p>
                </div>

                {isStaffingEmpty ? (
                  <p className="glass-inset flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-5 text-slate-600">
                    هنوز نیاز ساعتی یا ابلاغی برای امسال ثبت نشده است.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-700">
                        مدارس
                      </h3>
                      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <BalanceItem
                          label="ساعت مورد نیاز"
                          value={hoursFa(staffing.schools.requiredHours)}
                        />
                        <BalanceItem
                          label="ساعت ابلاغ‌شده"
                          value={hoursFa(staffing.schools.assignedHours)}
                        />
                        <BalanceItem
                          label="کسری مدارس"
                          value={hoursFa(staffing.schools.shortageHours)}
                          tone={staffing.schools.shortageHours > 0 ? "shortage" : "default"}
                        />
                        <BalanceItem
                          label="مازاد مدارس"
                          value={hoursFa(staffing.schools.surplusHours)}
                          tone={staffing.schools.surplusHours > 0 ? "surplus" : "default"}
                        />
                        <BalanceItem
                          label="تراز خالص"
                          value={signedHoursFa(staffing.schools.netHours)}
                          tone={
                            staffing.schools.netHours < 0
                              ? "shortage"
                              : staffing.schools.netHours > 0
                                ? "surplus"
                                : "default"
                          }
                          ltr
                        />
                      </dl>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-700">
                        واحدهای اداری، متعهدین خدمت و مأمورین
                      </h3>
                      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <BalanceItem
                          label="ساعت مورد نیاز"
                          value={hoursFa(staffing.adminUnits.requiredHours)}
                        />
                        <BalanceItem
                          label="ساعت ابلاغ‌شده"
                          value={hoursFa(staffing.adminUnits.assignedHours)}
                        />
                        <BalanceItem
                          label="کسری اداری"
                          value={hoursFa(staffing.adminUnits.shortageHours)}
                          tone={staffing.adminUnits.shortageHours > 0 ? "shortage" : "default"}
                        />
                        <BalanceItem
                          label="مازاد اداری"
                          value={hoursFa(staffing.adminUnits.surplusHours)}
                          tone={staffing.adminUnits.surplusHours > 0 ? "surplus" : "default"}
                        />
                        <BalanceItem
                          label="تراز خالص"
                          value={signedHoursFa(staffing.adminUnits.netHours)}
                          tone={
                            staffing.adminUnits.netHours < 0
                              ? "shortage"
                              : staffing.adminUnits.netHours > 0
                                ? "surplus"
                                : "default"
                          }
                          ltr
                        />
                      </dl>
                    </div>

                    <div className="space-y-2">
                      {staffing.schools.shortageHours > 0 ? (
                        <p className="flex items-start gap-2 rounded-xl bg-amber-50/90 px-3 py-2 text-xs leading-5 text-amber-800 ring-1 ring-amber-200/70">
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {hoursFa(staffing.schools.shortageHours)} کسری در
                            مدارس وجود دارد
                            {staffing.schools.surplusHours > 0
                              ? ` (در کنار ${hoursFa(staffing.schools.surplusHours)} مازاد در سایر رشته‌ها یا مدارس).`
                              : "."}
                          </span>
                        </p>
                      ) : null}
                      {staffing.schools.shortageHours === 0 &&
                      staffing.schools.surplusHours === 0 &&
                      staffing.adminUnits.shortageHours === 0 &&
                      staffing.adminUnits.surplusHours === 0 ? (
                        <p className="flex items-start gap-2 rounded-xl bg-emerald-50/90 px-3 py-2 text-xs leading-5 text-emerald-800 ring-1 ring-emerald-200/70">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>تراز کامل است: نیاز و ابلاغ برابرند.</span>
                        </p>
                      ) : (
                        <p className="text-[11px] leading-5 text-slate-500">
                          محاسبه به‌تفکیک (واحد، نقش، رشته) انجام می‌شود؛ به همین
                          دلیل مازاد یک رشته یا واحد اداری، کسری رشته یا مدرسه
                          دیگر را نمی‌پوشاند.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </Glass>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
