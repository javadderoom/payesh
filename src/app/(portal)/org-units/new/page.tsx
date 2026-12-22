import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requirePageUser } from "../../access";
import { OrgUnitForm } from "../org-unit-form";

export default async function NewOrgUnitPage() {
  await requirePageUser("org_units:edit");

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4">
      <Link
        href="/org-units"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به فهرست واحدها
      </Link>

      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">ثبت واحد سازمانی جدید</h1>
        <p className="text-xs text-slate-500">
          برای مدارس کد رسمی الزامی است؛ برای واحدهای اداری در صورت خالی‌بودن
          به‌صورت خودکار تولید می‌شود.
        </p>
      </header>

      <OrgUnitForm mode="create" />
    </main>
  );
}
