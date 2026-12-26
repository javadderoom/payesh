import { notFound } from "next/navigation";
import { CatalogsWorkspace } from "../catalogs-workspace";
import {
  CATALOG_SECTION_META,
  isCatalogSection,
  loadCatalogsPageData,
} from "../load-catalogs";

export default async function AdminCatalogsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!isCatalogSection(section)) {
    notFound();
  }

  const data = await loadCatalogsPageData();
  const meta = CATALOG_SECTION_META[section];

  return (
    <main className="space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">{meta.title}</h1>
        <p className="text-xs text-slate-500">{meta.description}</p>
      </header>

      <CatalogsWorkspace {...data} section={section} />
    </main>
  );
}
