import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { hasPermission } from "@/core/rbac/permissions";
import { listCatalogOptionsByCategories } from "@/modules/catalogs/service";
import { listOrgUnitOptions } from "@/modules/org-units/service";
import { requirePageUser } from "../../access";
import { OrgUnitForm } from "../org-unit-form";

const ORG_UNIT_CATALOG_CATEGORIES = [
  "unit_type",
  "unit_subtype",
  "education_level",
  "modality",
  "sub_modality",
  "governance_type",
  "gender_type",
  "shift_type",
  "sub_shift_type",
  "location_type",
  "annex_status",
  "complex_type",
  "activity_status",
] as const;

export default async function NewOrgUnitPage() {
  const user = await requirePageUser("org_units:edit");
  const [catalogOptions, parentSchoolOptions] = await Promise.all([
    listCatalogOptionsByCategories(user, ORG_UNIT_CATALOG_CATEGORIES),
    listOrgUnitOptions(user, { onlyActive: false }),
  ]);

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

      <OrgUnitForm
        mode="create"
        catalogOptions={catalogOptions}
        parentSchoolOptions={parentSchoolOptions}
        canManageCatalogs={hasPermission(user, "admin:manage_catalogs")}
      />
    </main>
  );
}
