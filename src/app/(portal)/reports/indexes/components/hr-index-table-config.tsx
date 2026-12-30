"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { DataColumn } from "@/components/ui/responsive-data-view";
import {
  computeEffectiveQuota,
  HR_INDEX_QUOTA_SCOPE_LABELS,
  HR_INDEX_UNIT_LABELS,
  type HrIndexRow,
} from "@/modules/hr-indexes/shared";
import {
  formatValue,
  HrIndexStatusBadge,
  signedValue,
} from "./hr-index-shared";

export function buildHrIndexColumns({
  canEdit,
  onEdit,
  onDelete,
}: {
  canEdit: boolean;
  onEdit: (row: HrIndexRow) => void;
  onDelete: (row: HrIndexRow) => void;
}): DataColumn<HrIndexRow>[] {
  return [
    {
      key: "rowNumber",
      header: "ردیف",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-500">
          {row.rowNumber !== null ? formatValue(row.rowNumber) : "—"}
        </span>
      ),
    },
    {
      key: "title",
      header: "عنوان شاخص",
      render: (row) => {
        const linkCount =
          (row.linkedPositionIds?.length ?? 0) +
          (row.linkedRoleTypes?.length ?? 0);
        return (
          <div className="min-w-[220px]">
            <p className="font-medium text-slate-800">{row.title}</p>
            {linkCount > 0 ? (
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-sky-700">
                <span>
                  اتصال: {formatValue(row.linkedRoleTypes?.length ?? 0)} نقش /{" "}
                  {formatValue(row.linkedPositionIds?.length ?? 0)} سمت
                </span>
                {row.quotaScope && row.quotaScope !== "all" ? (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                    {HR_INDEX_QUOTA_SCOPE_LABELS[row.quotaScope]}
                  </span>
                ) : null}
              </p>
            ) : null}
            {row.notes ? (
              <p className="mt-0.5 text-[11px] text-slate-500">{row.notes}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "unit",
      header: "واحد سنجش",
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {HR_INDEX_UNIT_LABELS[row.unit]}
        </span>
      ),
    },
    {
      key: "allocatedValue",
      header: "مصوب / مجوز مؤثر",
      render: (row) => {
        const eff = computeEffectiveQuota(row);
        return (
          <div className="space-y-0.5">
            <span dir="ltr" className="inline-block font-semibold text-slate-900">
              {formatValue(row.allocatedValue)}
            </span>
            {row.allocatedValue > 0 ? (
              <p className="text-[10px] text-slate-500">
                سقف {formatValue(eff.ratio)}٪:{" "}
                <span dir="ltr" className="inline-block font-medium text-sky-800">
                  {formatValue(eff.effectiveAllocated)}
                </span>
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "usedValue",
      header: "استفاده‌شده",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-700">
          {formatValue(row.usedValue)}
        </span>
      ),
    },
    {
      key: "remainingValue",
      header: "مانده مجوز مؤثر",
      render: (row) => {
        const eff = computeEffectiveQuota(row);
        return (
          <div className="space-y-0.5">
            <span
              dir="ltr"
              className={`inline-block font-semibold ${
                eff.effectiveRemaining < 0
                  ? "text-rose-700"
                  : eff.effectiveRemaining > 0
                    ? "text-sky-800"
                    : "text-slate-500"
              }`}
            >
              {signedValue(eff.effectiveRemaining)}
            </span>
            {eff.effectiveRemaining !== row.remainingValue ? (
              <p className="text-[10px] text-slate-400">
                ۱۰۰٪:{" "}
                <span dir="ltr" className="inline-block">
                  {signedValue(row.remainingValue)}
                </span>
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "changeRequestValue",
      header: "درخواست تغییر",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {formatValue(row.changeRequestValue)}
        </span>
      ),
    },
    {
      key: "status",
      header: "وضعیت",
      render: (row) => (
        <HrIndexStatusBadge status={computeEffectiveQuota(row).effectiveStatus} />
      ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "عملیات",
            render: (row: HrIndexRow) => (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`ویرایش ${row.title}`}
                  onClick={() => onEdit(row)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-50"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  ویرایش
                </button>
                <button
                  type="button"
                  aria-label={`حذف ${row.title}`}
                  onClick={() => onDelete(row)}
                  className="inline-flex items-center rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];
}

export function HrIndexMobileCard({
  row,
  canEdit,
  onEdit,
  onDelete,
}: {
  row: HrIndexRow;
  canEdit: boolean;
  onEdit: (row: HrIndexRow) => void;
  onDelete: (row: HrIndexRow) => void;
}) {
  const eff = computeEffectiveQuota(row);
  return (
    <article className="glass-panel space-y-2 rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">
          {row.rowNumber !== null ? (
            <span dir="ltr" className="me-1.5 inline-block text-xs text-slate-400">
              #{formatValue(row.rowNumber)}
            </span>
          ) : null}
          {row.title}
        </p>
        <HrIndexStatusBadge status={eff.effectiveStatus} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
        <div>
          <span className="block text-[10px] text-slate-400">
            مصوب / {formatValue(eff.ratio)}٪ ({HR_INDEX_UNIT_LABELS[row.unit]})
          </span>
          <span dir="ltr" className="inline-block font-semibold text-slate-900">
            {formatValue(row.allocatedValue)} / {formatValue(eff.effectiveAllocated)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] text-slate-400">استفاده‌شده</span>
          <span dir="ltr" className="inline-block">
            {formatValue(row.usedValue)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] text-slate-400">مانده مجوز</span>
          <span
            dir="ltr"
            className={`inline-block font-semibold ${
              eff.effectiveRemaining < 0 ? "text-rose-700" : "text-sky-800"
            }`}
          >
            {signedValue(eff.effectiveRemaining)}
          </span>
        </div>
      </div>
      {canEdit ? (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => onEdit(row)}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-800"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            ویرایش
          </button>
          <button
            type="button"
            onClick={() => onDelete(row)}
            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            حذف
          </button>
        </div>
      ) : null}
    </article>
  );
}
