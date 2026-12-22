import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listAcademicYears } from "@/modules/catalogs/service";
import { requirePageUser } from "../../access";
import { OrgUnitImportForm } from "./org-unit-import-form";

export default async function OrgUnitImportPage() {
  const user = await requirePageUser("org_units:edit");
  const years = await listAcademicYears(user);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-4">
      <Link
        href="/org-units"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به فهرست واحدها
      </Link>

      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">
          ورود گروهی واحدهای سازمانی
        </h1>
        <p className="text-xs text-slate-500">
          فایل JSON خروجی سامانه وزارتی را بارگذاری کنید؛ ابتدا پیش‌نمایش
          نمایش داده می‌شود و پس از تأیید شما به‌صورت تراکنشی ثبت می‌شود.
        </p>
      </header>

      <OrgUnitImportForm
        academicYears={years.map((y) => ({
          id: y.id,
          code: y.code,
          title: y.title,
          isCurrent: y.isCurrent,
        }))}
      />
    </main>
  );
}
