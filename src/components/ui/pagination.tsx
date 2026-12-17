import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

const numberFa = new Intl.NumberFormat("fa-IR");

const linkClass =
  "inline-flex min-h-9 items-center gap-1 rounded-xl bg-white/50 px-3 font-medium text-slate-700 ring-1 ring-white/60 backdrop-blur transition-colors hover:bg-white/75";
const disabledClass =
  "inline-flex min-h-9 items-center gap-1 rounded-xl px-3 font-medium text-slate-400";

export interface PaginationProps {
  page: number;
  totalPages: number;
  /** Builds the link for a page, keeping the current filters. */
  hrefForPage: (page: number) => string;
}

/** Persian prev/next pager shared by every list page. */
export function Pagination({ page, totalPages, hrefForPage }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="صفحه‌بندی"
      className="flex items-center justify-between gap-2 text-xs text-slate-600"
    >
      <span>
        صفحه {numberFa.format(page)} از {numberFa.format(totalPages)}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={hrefForPage(page - 1)} className={linkClass}>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            قبلی
          </Link>
        ) : (
          <span className={disabledClass}>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            قبلی
          </span>
        )}
        {page < totalPages ? (
          <Link href={hrefForPage(page + 1)} className={linkClass}>
            بعدی
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span className={disabledClass}>
            بعدی
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}
