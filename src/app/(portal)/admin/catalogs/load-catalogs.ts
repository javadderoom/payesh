import {
  listAcademicYears,
  listCatalogItems,
  listPositions,
  listTeachingDisciplines,
} from "@/modules/catalogs/service";
import { requirePageUser } from "../../access";

export type CatalogSection = "years" | "positions" | "disciplines" | "lookups";

export const CATALOG_SECTION_META: Record<
  CatalogSection,
  { title: string; description: string }
> = {
  years: {
    title: "سال‌های تحصیلی",
    description: "تعریف سال‌های تحصیلی و انتخاب سال جاری سامانه",
  },
  positions: {
    title: "سمت‌های سازمانی",
    description: "مدیریت عنوان سمت، نقش پایه، ساعت موظفی پیش‌فرض و نیاز به رشته",
  },
  disciplines: {
    title: "رشته‌های تدریس",
    description: "مدیریت رشته‌های تدریس و نام‌های معادل برای تطبیق و ایمپورت",
  },
  lookups: {
    title: "مقادیر پایه فرم‌ها",
    description: "ویرایش پویای همه فهرست‌های انتخابی فرم‌های واحد سازمانی و پرسنل",
  },
};

export function isCatalogSection(raw: string): raw is CatalogSection {
  return (
    raw === "years" ||
    raw === "positions" ||
    raw === "disciplines" ||
    raw === "lookups"
  );
}

/** Shared server loader for `/admin/catalogs/[section]`. */
export async function loadCatalogsPageData() {
  const user = await requirePageUser("admin:manage_catalogs");

  const [years, positions, disciplines, items] = await Promise.all([
    listAcademicYears(user),
    listPositions(user, true),
    listTeachingDisciplines(user, true),
    listCatalogItems(user, { includeInactive: true }),
  ]);

  return {
    years: years.map((y) => ({
      id: y.id,
      code: y.code,
      title: y.title,
      isCurrent: y.isCurrent,
    })),
    positions: positions.map((p) => ({
      id: p.id,
      code: p.code,
      title: p.title,
      roleType: p.roleType,
      defaultObligatedHours: p.defaultObligatedHours,
      requiresDiscipline: p.requiresDiscipline,
      isActive: p.isActive,
    })),
    disciplines: disciplines.map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      aliases: d.aliases ?? [],
      isActive: d.isActive,
    })),
    items: items.map((item) => ({
      id: item.id,
      category: item.category,
      code: item.code,
      label: item.label,
      sortOrder: item.sortOrder,
      isActive: item.isActive,
      isSystem: item.isSystem,
    })),
  };
}
