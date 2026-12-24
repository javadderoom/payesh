export type PageWindowItem = number | "ellipsis";

/** Build compact page numbers with ellipses around the active page. */
export function getPageWindow(
  currentPage: number,
  totalPages: number,
  siblingCount = 1
): PageWindowItem[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const start = Math.max(2, currentPage - siblingCount);
  const end = Math.min(totalPages - 1, currentPage + siblingCount);

  const items: PageWindowItem[] = [1];
  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    items.push(p);
  }
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

/** Build a URL string preserving existing filter params plus page/pageSize. */
export function buildPaginationHref({
  basePath,
  query,
  page,
  pageSize,
  defaultPageSize,
}: {
  basePath: string;
  query: Record<string, string>;
  page: number;
  pageSize?: number;
  defaultPageSize?: number;
}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value && key !== "page" && key !== "pageSize") {
      params.set(key, value);
    }
  }
  if (pageSize && defaultPageSize && pageSize !== defaultPageSize) {
    params.set("pageSize", String(pageSize));
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const suffix = params.toString();
  return suffix ? `${basePath}?${suffix}` : basePath;
}

/** Safely parse a pageSize URL parameter against allowed options. */
export function parsePageSize(
  raw: string | undefined,
  allowed: readonly number[],
  fallback: number
): number {
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && allowed.includes(parsed)) {
    return parsed;
  }
  return fallback;
}
