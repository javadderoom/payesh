"use client";

import type { AnalyticsBucket } from "@/modules/staffing/analytics";
import { hoursFa, numberFa } from "./analysis-shared";

export function BucketBars({
  items,
  tone = "rose",
  onSelect,
  emptyLabel = "موردی ثبت نشده است.",
}: {
  items: readonly AnalyticsBucket[];
  tone?: "rose" | "sky" | "emerald" | "amber" | "violet";
  onSelect?: (key: string) => void;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-slate-400">{emptyLabel}</p>;
  }
  const max = Math.max(...items.map((i) => i.hours), 1);
  const barColors: Record<typeof tone, string> = {
    rose: "bg-rose-500/80",
    sky: "bg-sky-600/80",
    emerald: "bg-emerald-500/80",
    amber: "bg-amber-500/80",
    violet: "bg-violet-500/80",
  };

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const widthPct = Math.max(2, Math.round((item.hours / max) * 100));
        const content = (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{item.label}</span>
              <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-600">
                <strong className="text-slate-900">{hoursFa(item.hours)}</strong>
                {" · "}
                {numberFa.format(item.rows)} ردیف ({numberFa.format(item.sharePercent)}٪)
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={`h-full rounded-full transition-all ${barColors[tone]}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </>
        );

        return (
          <li key={item.key}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(item.key)}
                className="w-full rounded-xl p-1.5 text-start transition-colors hover:bg-white/60"
              >
                {content}
              </button>
            ) : (
              <div className="p-1">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
