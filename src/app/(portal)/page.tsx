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
import { getDashboardStats } from "@/modules/reporting/dashboard-stats";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;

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

function BalanceItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/50 px-3 py-2 ring-1 ring-white/70">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const stats = await getDashboardStats(user);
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
                    : `${numberFa.format(stats.orgUnits.schools)} مدرسه و ${numberFa.format(stats.orgUnits.adminUnits)} واحد اداری`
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
                label="کسری ساعتی"
                value={hoursFa(staffing.shortageHours)}
                hint={
                  staffing.surplusHours > 0
                    ? `در مقابل ${hoursFa(staffing.surplusHours)} مازاد`
                    : "جمع کمبود مدارس در برابر ابلاغ‌ها"
                }
                icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}
          </section>

          {staffing ? (
            <section aria-label="تراز ساعتی">
              <Glass className={`${glassCard} space-y-3`} style={glassShadow}>
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-sky-700" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-800">
                    تراز ساعتی سال تحصیلی جاری
                  </h2>
                </div>

                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <BalanceItem
                    label="ساعت مورد نیاز"
                    value={hoursFa(staffing.requiredHours)}
                  />
                  <BalanceItem
                    label="ساعت ابلاغ‌شده"
                    value={hoursFa(staffing.assignedHours)}
                  />
                  <BalanceItem
                    label="کسری"
                    value={hoursFa(staffing.shortageHours)}
                  />
                  <BalanceItem
                    label="مازاد"
                    value={hoursFa(staffing.surplusHours)}
                  />
                </dl>

                <div className="space-y-2">
                  {isStaffingEmpty ? (
                    <p className="flex items-start gap-2 rounded-xl bg-slate-50/80 px-3 py-2 text-xs leading-5 text-slate-600 ring-1 ring-slate-200/70">
                      هنوز نیاز ساعتی یا ابلاغی برای امسال ثبت نشده است.
                    </p>
                  ) : (
                    <>
                      {staffing.shortageHours > 0 ? (
                        <p className="flex items-start gap-2 rounded-xl bg-amber-50/90 px-3 py-2 text-xs leading-5 text-amber-800 ring-1 ring-amber-200/70">
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {hoursFa(staffing.shortageHours)} کسری: نیاز مدارس
                            از ساعات ابلاغ‌شده بیشتر است.
                          </span>
                        </p>
                      ) : null}
                      {staffing.surplusHours > 0 ? (
                        <p className="flex items-start gap-2 rounded-xl bg-sky-50/90 px-3 py-2 text-xs leading-5 text-sky-800 ring-1 ring-sky-200/70">
                          <TrendingUp
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {hoursFa(staffing.surplusHours)} مازاد: ساعات
                            ابلاغ‌شده از نیاز مدارس بیشتر است.
                          </span>
                        </p>
                      ) : null}
                      {staffing.shortageHours === 0 &&
                      staffing.surplusHours === 0 ? (
                        <p className="flex items-start gap-2 rounded-xl bg-emerald-50/90 px-3 py-2 text-xs leading-5 text-emerald-800 ring-1 ring-emerald-200/70">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>تراز کامل است: نیاز و ابلاغ برابرند.</span>
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              </Glass>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
