"use client";

import { startTransition, useMemo, useState } from "react";
import { Plus, RefreshCw, Search } from "lucide-react";
import { Button, Input } from "glisse";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizePersianText } from "@/core/normalization";
import {
  CATALOG_CATEGORIES,
  getCatalogCategoryMeta,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import { syncCatalogItemsAction } from "./actions";
import {
  CatalogDisciplinesTable,
  DisciplineDialog,
} from "./components/catalog-disciplines-section";
import {
  CatalogLookupsTable,
  LookupItemDialog,
} from "./components/catalog-lookups-section";
import {
  CatalogPositionsTable,
  PositionDialog,
} from "./components/catalog-positions-section";
import {
  numberFa,
  STATUS_FILTER_ITEMS,
  type CatalogAcademicYear,
  type CatalogDiscipline,
  type CatalogLookupItem,
  type CatalogPosition,
  type CatalogsWorkspaceProps,
} from "./components/catalog-shared";
import { CatalogYearsSection } from "./components/catalog-years-section";

export type {
  CatalogAcademicYear,
  CatalogDiscipline,
  CatalogLookupItem,
  CatalogPosition,
  CatalogsWorkspaceProps,
};

/** Searchable, paginated full-CRUD workspace for one catalog section routed via the sidebar. */
export function CatalogsWorkspace({
  section,
  years,
  positions,
  disciplines,
  items,
}: CatalogsWorkspaceProps) {
  const tab = section;
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [category, setCategory] = useState<CatalogCategoryKey>("education_level");

  const [posDialogOpen, setPosDialogOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<CatalogPosition | null>(null);
  const [discDialogOpen, setDiscDialogOpen] = useState(false);
  const [editingDisc, setEditingDisc] = useState<CatalogDiscipline | null>(null);
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogLookupItem | null>(null);
  const [syncing, setSyncing] = useState(false);

  const normalizedQuery = normalizePersianText(query).toLowerCase();

  const filteredPositions = useMemo(
    () =>
      positions.filter((pos) => {
        if (statusFilter === "active" && !pos.isActive) return false;
        if (statusFilter === "inactive" && pos.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          pos.title.toLowerCase().includes(normalizedQuery) ||
          pos.code.toLowerCase().includes(normalizedQuery)
        );
      }),
    [positions, statusFilter, normalizedQuery]
  );

  const filteredDisciplines = useMemo(
    () =>
      disciplines.filter((disc) => {
        if (statusFilter === "active" && !disc.isActive) return false;
        if (statusFilter === "inactive" && disc.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          disc.name.toLowerCase().includes(normalizedQuery) ||
          disc.code.toLowerCase().includes(normalizedQuery) ||
          disc.aliases.some((alias) => alias.toLowerCase().includes(normalizedQuery))
        );
      }),
    [disciplines, statusFilter, normalizedQuery]
  );

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (item.category !== category) return false;
        if (statusFilter === "active" && !item.isActive) return false;
        if (statusFilter === "inactive" && item.isActive) return false;
        if (!normalizedQuery) return true;
        return (
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.code.toLowerCase().includes(normalizedQuery)
        );
      }),
    [items, category, statusFilter, normalizedQuery]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const activeCategoryMeta = getCatalogCategoryMeta(category);

  function handleSync() {
    setSyncing(true);
    startTransition(async () => {
      const res = await syncCatalogItemsAction();
      setSyncing(false);
      if (res.ok) {
        toast.success(res.message ?? "همگام‌سازی انجام شد.");
      } else {
        toast.error(res.error ?? "همگام‌سازی ناموفق بود.");
      }
    });
  }

  function handlePageSizeChange(next: number) {
    setPageSize(next);
    setPage(1);
  }

  const pagedPositions = filteredPositions.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  const pagedDisciplines = filteredDisciplines.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  const pagedItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      {tab === "years" ? <CatalogYearsSection years={years} /> : null}

      {tab !== "years" ? (
        <section className="glass-panel space-y-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {tab === "lookups" ? (
                <div className="w-60">
                  <Select
                    aria-label="دسته‌بندی مقادیر پایه"
                    items={CATALOG_CATEGORIES.map((cat) => ({
                      value: cat.key,
                      label: `${cat.label} (${numberFa.format(categoryCounts.get(cat.key) ?? 0)})`,
                    }))}
                    value={category}
                    onValueChange={(next) => {
                      setCategory(next as CatalogCategoryKey);
                      setPage(1);
                    }}
                    size="md"
                  />
                </div>
              ) : null}

              <div className="w-64 max-w-full">
                <Input
                  value={query}
                  onValueChange={(next) => {
                    setQuery(next);
                    setPage(1);
                  }}
                  placeholder="جستجو در نام یا کد…"
                  icon={<Search className="h-4 w-4" aria-hidden="true" />}
                  size="md"
                />
              </div>

              <div className="w-36">
                <Select
                  aria-label="فیلتر وضعیت"
                  items={STATUS_FILTER_ITEMS}
                  value={statusFilter}
                  onValueChange={(next) => {
                    setStatusFilter(next);
                    setPage(1);
                  }}
                  size="md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "lookups" ? (
                <Button
                  type="button"
                  variant="glass"
                  size="md"
                  loading={syncing}
                  onClick={handleSync}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  همگام‌سازی از داده‌های موجود
                </Button>
              ) : null}

              {tab === "positions" ? (
                <>
                  <Button
                    type="button"
                    variant="filled"
                    size="md"
                    onClick={() => {
                      setEditingPos(null);
                      setPosDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    افزودن سمت
                  </Button>
                  <PositionDialog
                    editing={editingPos}
                    open={posDialogOpen}
                    onOpenChange={(open) => {
                      setPosDialogOpen(open);
                      if (!open) setEditingPos(null);
                    }}
                  />
                </>
              ) : null}

              {tab === "disciplines" ? (
                <>
                  <Button
                    type="button"
                    variant="filled"
                    size="md"
                    onClick={() => {
                      setEditingDisc(null);
                      setDiscDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    افزودن رشته
                  </Button>
                  <DisciplineDialog
                    editing={editingDisc}
                    open={discDialogOpen}
                    onOpenChange={(open) => {
                      setDiscDialogOpen(open);
                      if (!open) setEditingDisc(null);
                    }}
                  />
                </>
              ) : null}

              {tab === "lookups" ? (
                <>
                  {!activeCategoryMeta?.lockCode ? (
                    <Button
                      type="button"
                      variant="filled"
                      size="md"
                      onClick={() => {
                        setEditingItem(null);
                        setItemDialogOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      افزودن مقدار
                    </Button>
                  ) : null}
                  <LookupItemDialog
                    category={category}
                    editing={editingItem}
                    open={itemDialogOpen}
                    onOpenChange={(open) => {
                      setItemDialogOpen(open);
                      if (!open) setEditingItem(null);
                    }}
                  />
                </>
              ) : null}
            </div>
          </div>

          {tab === "lookups" && activeCategoryMeta ? (
            <p className="text-xs text-slate-500">
              {activeCategoryMeta.description}
            </p>
          ) : null}

          {tab === "positions" ? (
            <CatalogPositionsTable
              rows={pagedPositions}
              totalItems={filteredPositions.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={handlePageSizeChange}
              onEdit={(pos) => {
                setEditingPos(pos);
                setPosDialogOpen(true);
              }}
            />
          ) : null}

          {tab === "disciplines" ? (
            <CatalogDisciplinesTable
              rows={pagedDisciplines}
              totalItems={filteredDisciplines.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={handlePageSizeChange}
              onEdit={(disc) => {
                setEditingDisc(disc);
                setDiscDialogOpen(true);
              }}
            />
          ) : null}

          {tab === "lookups" ? (
            <CatalogLookupsTable
              rows={pagedItems}
              totalItems={filteredItems.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={handlePageSizeChange}
              onEdit={(item) => {
                setEditingItem(item);
                setItemDialogOpen(true);
              }}
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
