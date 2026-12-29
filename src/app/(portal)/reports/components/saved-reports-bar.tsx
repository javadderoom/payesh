"use client";

import { Bookmark, Trash2 } from "lucide-react";
import type { SavedReportSummary } from "./report-shared";

export function SavedReportsBar({
  savedReports,
  onLoad,
  onDelete,
}: {
  savedReports: SavedReportSummary[];
  onLoad: (saved: SavedReportSummary) => void;
  onDelete: (id: string) => void;
}) {
  if (savedReports.length === 0) return null;

  return (
    <section aria-label="گزارش‌های ذخیره‌شده" className="glass-panel rounded-2xl p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        <Bookmark className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
        گزارش‌های ذخیره‌شده
      </p>
      <div className="flex flex-wrap gap-2">
        {savedReports.map((saved) => (
          <div
            key={saved.id}
            className="inline-flex items-center gap-1 rounded-full bg-white/70 pe-2 ps-3 py-1 text-xs ring-1 ring-slate-200/80"
          >
            <button
              type="button"
              onClick={() => onLoad(saved)}
              className="font-medium text-sky-800 hover:underline"
            >
              {saved.title}
            </button>
            {saved.isOwner ? (
              <button
                type="button"
                aria-label={`حذف ${saved.title}`}
                onClick={() => onDelete(saved.id)}
                className="ms-1 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
