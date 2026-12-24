import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  buildPaginationHref,
  getPageWindow,
} from "@/components/ui/pagination-utils";

const numberFa = new Intl.NumberFormat("fa-IR");
export const DEFAULT_PAGE_SIZE_OPTIONS = [20, 50, 100, 200] as const;

const linkClass =
  "inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-xl bg-white/50 px-2.5 font-medium text-slate-700 ring-1 ring-white/60 backdrop-blur transition-colors hover:bg-white/75";
const activeClass =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-sky-700 px-2.5 font-semibold text-white shadow-sm ring-1 ring-sky-800/30";
const disabledClass =
  "inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-xl px-2.5 font-medium text-slate-400";

export interface PaginationProps {
  page: number;
  totalPages: number;
  /** Optional total row count to show exact range (e.g. نمایش ۱–۲۰ از ۱۶۲). */
  totalItems?: number;
  /** Current page size (used for range text and page-size selector). */
  pageSize?: number;
  /** Default page size omitted from the URL query string. */
  defaultPageSize?: number;
  /** Selectable page sizes when basePath is provided. */
  pageSizeOptions?: readonly number[];
  /** Serializable base path + query params for full pagination controls. */
  basePath?: string;
  query?: Record<string, string>;
  /** Legacy link builder for pure server/test usage without controls. */
  hrefForPage?: (page: number) => string;
}

/** Persian numbered pager with row range, first/last, page-size selector, and jump-to-page. */
export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  defaultPageSize = 20,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  basePath,
  query = {},
  hrefForPage,
}: PaginationProps) {
  const minOption = Math.min(...pageSizeOptions);
  const showSizeControl = Boolean(basePath && pageSize);
  const hasAnythingToShow =
    totalPages > 1 ||
    (showSizeControl && totalItems !== undefined && totalItems > minOption);

  if (!hasAnythingToShow) return null;

  const resolveHref = (target: number) => {
    if (basePath) {
      return buildPaginationHref({
        basePath,
        query,
        page: target,
        pageSize,
        defaultPageSize,
      });
    }
    return hrefForPage ? hrefForPage(target) : `#page-${target}`;
  };

  const safePage = Math.min(totalPages, Math.max(1, page));
  const rangeStart =
    totalItems && pageSize ? (safePage - 1) * pageSize + 1 : null;
  const rangeEnd =
    totalItems && pageSize ? Math.min(totalItems, safePage * pageSize) : null;
  const windowItems = getPageWindow(safePage, totalPages);

  return (
    <nav
      aria-label="صفحه‌بندی"
      className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {rangeStart !== null && rangeEnd !== null && totalItems !== undefined
            ? `نمایش ${numberFa.format(rangeStart)}–${numberFa.format(rangeEnd)} از ${numberFa.format(totalItems)} · `
            : null}
          صفحه {numberFa.format(safePage)} از {numberFa.format(totalPages)}
        </span>

        {showSizeControl && basePath && pageSize ? (
          <PaginationControls
            basePath={basePath}
            query={query}
            page={safePage}
            totalPages={totalPages}
            pageSize={pageSize}
            defaultPageSize={defaultPageSize}
            pageSizeOptions={pageSizeOptions}
          />
        ) : null}
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {safePage > 1 ? (
            <Link
              href={resolveHref(1)}
              aria-label="صفحه اول"
              className={linkClass}
            >
              <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-hidden="true" className={disabledClass}>
              <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}

          {safePage > 1 ? (
            <Link href={resolveHref(safePage - 1)} className={linkClass}>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">قبلی</span>
            </Link>
          ) : (
            <span className={disabledClass}>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">قبلی</span>
            </span>
          )}

          {windowItems.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="px-1 text-slate-400"
              >
                …
              </span>
            ) : item === safePage ? (
              <span
                key={item}
                aria-current="page"
                className={activeClass}
              >
                {numberFa.format(item)}
              </span>
            ) : (
              <Link
                key={item}
                href={resolveHref(item)}
                aria-label={`صفحه ${numberFa.format(item)}`}
                className={linkClass}
              >
                {numberFa.format(item)}
              </Link>
            )
          )}

          {safePage < totalPages ? (
            <Link href={resolveHref(safePage + 1)} className={linkClass}>
              <span className="hidden sm:inline">بعدی</span>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span className={disabledClass}>
              <span className="hidden sm:inline">بعدی</span>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}

          {safePage < totalPages ? (
            <Link
              href={resolveHref(totalPages)}
              aria-label="صفحه آخر"
              className={linkClass}
            >
              <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-hidden="true" className={disabledClass}>
              <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      ) : null}
    </nav>
  );
}
