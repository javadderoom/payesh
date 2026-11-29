import { Building2, FileSpreadsheet, ShieldCheck, Users } from "lucide-react";

const modules = [
  {
    title: "واحدهای سازمانی و مدارس",
    description: "ثبت و مدیریت مدارس، واحدهای اداری و نیاز ساعتی هر واحد",
    status: "در انتظار پیاده‌سازی",
    icon: Building2,
  },
  {
    title: "پرسنل و ابلاغ‌ها",
    description: "مدیریت کادر مدارس و اداری، ساعات موظف و غیرموظف و سمت‌های ترکیبی",
    status: "در انتظار پیاده‌سازی",
    icon: Users,
  },
  {
    title: "گزارش‌ساز پویا و تراز",
    description: "تحلیل دوطرفه کمبود و مازاد ساعتی کل منطقه و خروجی ایمن اکسل",
    status: "در انتظار پیاده‌سازی",
    icon: FileSpreadsheet,
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>میزبانی داخلی و مستقل • قدم ۱-الف</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            سامانه یکپارچه «پایش»
          </h1>
          <p className="text-sm text-slate-600">
            هسته مدیریت و گزارش‌گیری یکپارچه اداره آموزش و پرورش منطقه
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-700">
            فاز اول: در حال راه‌اندازی
          </span>
        </div>
      </header>

      <section
        aria-label="بخش‌های اصلی سامانه"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {modules.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.title}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  {item.title}
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  {item.description}
                </p>
              </div>
              <div className="border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
                {item.status}
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
