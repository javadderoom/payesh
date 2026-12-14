import type { ReactNode } from "react";

export interface DataColumn<T> {
  /** Key of the row field to show by default, or a stable column id. */
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  className?: string;
}

export interface ResponsiveDataViewProps<T> {
  columns: readonly DataColumn<T>[];
  rows: readonly T[];
  /** Mobile card for one row; the table is hidden below `md`. */
  renderCard: (row: T) => ReactNode;
  getRowKey?: (row: T, index: number) => string;
  emptyState?: ReactNode;
  /** Accessible name for the mobile card list. */
  cardListLabel?: string;
}

/**
 * One dataset, two shapes: a standard table from `md` up and a single-column
 * stack of cards on phones, as the design brief requires.
 */
export function ResponsiveDataView<T>({
  columns,
  rows,
  renderCard,
  getRowKey,
  emptyState,
  cardListLabel,
}: ResponsiveDataViewProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500">
        {emptyState ?? "داده‌ای برای نمایش نیست."}
      </div>
    );
  }

  const rowKey = (row: T, index: number) =>
    getRowKey ? getRowKey(row, index) : String(index);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white md:block">
        <table className="w-full text-right text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 font-medium ${column.className ?? ""}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr key={rowKey(row, index)} className="hover:bg-slate-50/70">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-3 align-middle text-slate-700 ${column.className ?? ""}`}
                  >
                    {column.render
                      ? column.render(row)
                      : ((row as Record<string, ReactNode>)[column.key] ?? null)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul
        className="grid grid-cols-1 gap-3 md:hidden"
        aria-label={cardListLabel}
      >
        {rows.map((row, index) => (
          <li key={rowKey(row, index)}>{renderCard(row)}</li>
        ))}
      </ul>
    </>
  );
}
