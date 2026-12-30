"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { buildPaginationHref, getPageWindow } from "@/components/ui/pagination-utils";
import { normalizeDigits } from "@/core/normalization";

const numberFa = new Intl.NumberFormat("fa-IR");

const buttonClass =
  "inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-xl bg-white/50 px-2.5 text-xs font-medium text-slate-700 ring-1 ring-white/60 backdrop-blur transition-colors hover:bg-white/75 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-slate-400 disabled:ring-0";
const activeButtonClass =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-sky-700 px-2.5 text-xs font-semibold text-white shadow-sm ring-1 ring-sky-800/30";

export interface PaginationControlsProps {
  basePath: string;
  query: Record<string, string>;
  page: number;
  totalPages: number;
  pageSize: number;
  defaultPageSize: number;
  pageSizeOptions: readonly number[];
}

/** Client-side page-size selector and jump-to-page input for server-paginated lists. */
export function PaginationControls({
  basePath,
  query,
  page,
  totalPages,
  pageSize,
  defaultPageSize,
  pageSizeOptions,
}: PaginationControlsProps) {
  const router = useRouter();
  const [jumpValue, setJumpValue] = useState("");

  const sizeItems = pageSizeOptions.map((size) => ({
    value: String(size),
    label: `${numberFa.format(size)} در صفحه`,
  }));

  function handlePageSizeChange(nextRaw: string) {
    const nextSize = Number(nextRaw);
    if (!Number.isFinite(nextSize) || nextSize <= 0) return;
    router.push(
      buildPaginationHref({
        basePath,
        query,
        page: 1,
        pageSize: nextSize,
        defaultPageSize,
      })
    );
  }

  function handleJumpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(normalizeDigits(jumpValue).trim());
    if (!Number.isInteger(parsed) || parsed < 1) return;
    const target = Math.min(totalPages, Math.max(1, parsed));
    setJumpValue("");
    router.push(
      buildPaginationHref({
        basePath,
        query,
        page: target,
        pageSize,
        defaultPageSize,
      })
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-32">
        <Select
          aria-label="تعداد ردیف در صفحه"
          items={sizeItems}
          value={String(pageSize)}
          onValueChange={handlePageSizeChange}
          size="sm"
        />
      </div>

      {totalPages > 5 ? (
        <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
          <label htmlFor="pagination-jump" className="sr-only">
            رفتن به صفحه
          </label>
          <input
            id="pagination-jump"
            type="number"
            min={1}
            max={totalPages}
            inputMode="numeric"
            dir="ltr"
            value={jumpValue}
            onChange={(event) => setJumpValue(event.target.value)}
            placeholder={String(page)}
            className="h-8 w-16 rounded-xl border border-white/60 bg-white/60 px-2 text-center text-xs text-slate-800 shadow-inner focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/25"
          />
          <button
            type="submit"
            className="inline-flex h-8 items-center rounded-xl bg-white/60 px-2.5 text-xs font-medium text-slate-700 ring-1 ring-white/70 transition-colors hover:bg-white/85"
          >
            برو
          </button>
        </form>
      ) : null}
    </div>
  );
}

export interface ClientPaginationProps {
  page: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

/** Interactive pagination bar for client-side tables (catalog tabs, report preview). */
export function ClientPagination({
  page,
  totalItems,
  pageSize,
  pageSizeOptions = [20, 50, 100, 200],
  onPageChange,
  onPageSizeChange,
}: ClientPaginationProps) {
  const jumpId = useId();
  const [jumpValue, setJumpValue] = useState("");
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const minOption = Math.min(...pageSizeOptions);
  if (totalItems === 0 || (totalPages <= 1 && totalItems <= minOption)) {
    return null;
  }

  const safePage = Math.min(totalPages, Math.max(1, page));
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  const windowItems = getPageWindow(safePage, totalPages);

  function handleJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(normalizeDigits(jumpValue).trim());
    if (!Number.isInteger(parsed) || parsed < 1) return;
    setJumpValue("");
    onPageChange(Math.min(totalPages, Math.max(1, parsed)));
  }

  return (
    <nav
      aria-label="صفحه‌بندی"
      className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          نمایش {numberFa.format(start)}–{numberFa.format(end)} از{" "}
          {numberFa.format(totalItems)} · صفحه {numberFa.format(safePage)} از{" "}
          {numberFa.format(totalPages)}
        </span>
        {onPageSizeChange ? (
          <div className="w-32">
            <Select
              aria-label="تعداد ردیف در صفحه"
              items={pageSizeOptions.map((size) => ({
                value: String(size),
                label: `${numberFa.format(size)} در صفحه`,
              }))}
              value={String(pageSize)}
              onValueChange={(next) => onPageSizeChange(Number(next))}
              size="sm"
            />
          </div>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            aria-label="صفحه اول"
            onClick={() => onPageChange(1)}
            className={buttonClass}
          >
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            aria-label="قبلی"
            onClick={() => onPageChange(safePage - 1)}
            className={buttonClass}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">قبلی</span>
          </button>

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
                className={activeButtonClass}
              >
                {numberFa.format(item)}
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`صفحه ${numberFa.format(item)}`}
                onClick={() => onPageChange(item)}
                className={buttonClass}
              >
                {numberFa.format(item)}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            aria-label="بعدی"
            onClick={() => onPageChange(safePage + 1)}
            className={buttonClass}
          >
            <span className="hidden sm:inline">بعدی</span>
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            aria-label="صفحه آخر"
            onClick={() => onPageChange(totalPages)}
            className={buttonClass}
          >
            <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {totalPages > 5 ? (
            <form onSubmit={handleJump} className="ms-1 flex items-center gap-1.5">
              <label htmlFor={jumpId} className="sr-only">
                رفتن به صفحه
              </label>
              <input
                id={jumpId}
                type="number"
                min={1}
                max={totalPages}
                inputMode="numeric"
                dir="ltr"
                value={jumpValue}
                onChange={(event) => setJumpValue(event.target.value)}
                placeholder={String(safePage)}
                className="h-8 w-16 rounded-xl border border-white/60 bg-white/60 px-2 text-center text-xs text-slate-800 shadow-inner focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/25"
              />
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-xl bg-white/60 px-2.5 text-xs font-medium text-slate-700 ring-1 ring-white/70 transition-colors hover:bg-white/85"
              >
                برو
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
