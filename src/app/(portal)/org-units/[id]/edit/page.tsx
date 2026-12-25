import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { hasPermission, NotFoundError } from "@/core/rbac/permissions";
import { listCatalogOptionsByCategories } from "@/modules/catalogs/service";
import {
  getOrgUnitDetail,
  listOrgUnitOptions,
} from "@/modules/org-units/service";
import { requirePageUser } from "../../../access";
import { OrgUnitForm } from "../../org-unit-form";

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

export default async function EditOrgUnitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("org_units:edit");
  const { id } = await params;

  let unit;
  let catalogOptions;
  let parentSchoolOptions;
  try {
    [unit, catalogOptions, parentSchoolOptions] = await Promise.all([
      getOrgUnitDetail(user, id),
      listCatalogOptionsByCategories(user, ORG_UNIT_CATALOG_CATEGORIES),
      listOrgUnitOptions(user, { onlyActive: false }),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4">
      <Link
        href={`/org-units/${unit.id}`}
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به {unit.name}
      </Link>

      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">ویرایش واحد سازمانی</h1>
        <p className="text-xs text-slate-500">
          تغییرات دستی در تاریخچه ممیزی و متادیتای واحد ثبت می‌شود.
        </p>
      </header>

      <OrgUnitForm
        mode="edit"
        unit={unit}
        catalogOptions={catalogOptions}
        parentSchoolOptions={parentSchoolOptions}
        canManageCatalogs={hasPermission(user, "admin:manage_catalogs")}
      />
    </main>
  );
}
