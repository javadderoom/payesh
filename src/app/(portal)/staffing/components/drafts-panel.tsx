"use client";

import Link from "next/link";
import { CheckCircle2, Download, Trash2 } from "lucide-react";
import { Button, Input } from "glisse";
import { ClientPagination } from "@/components/ui/pagination-controls";
import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import type { DraftAssignmentRow } from "@/modules/staffing/service";
import { hoursFa, numberFa } from "./workbench-shared";

export interface DraftsPanelProps {
  canEdit: boolean;
  canExport: boolean;
  pending: boolean;
  draftSearch: string;
  filteredDraftsCount: number;
  pagedDrafts: DraftAssignmentRow[];
  page: number;
  pageSize: number;
  selectedDraftIds: Record<string, boolean>;
  selectedIdsList: string[];
  decreeEdits: Record<string, string>;
  exportHref: string;
  onDraftSearchChange: (value: string) => void;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string, checked: boolean) => void;
  onDecreeEditChange: (id: string, value: string) => void;
  onPromote: (ids: string[]) => void;
  onDelete: (row: DraftAssignmentRow) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function DraftsPanel({
  canEdit,
  canExport,
  pending,
  draftSearch,
  filteredDraftsCount,
  pagedDrafts,
  page,
  pageSize,
  selectedDraftIds,
  selectedIdsList,
  decreeEdits,
  exportHref,
  onDraftSearchChange,
  onToggleSelectAll,
  onToggleSelectOne,
  onDecreeEditChange,
  onPromote,
  onDelete,
  onPageChange,
  onPageSizeChange,
}: DraftsPanelProps) {
  const draftColumns: DataColumn<DraftAssignmentRow>[] = [
    ...(canEdit
      ? [
          {
            key: "select",
            header: "انتخاب",
            render: (row: DraftAssignmentRow) => (
              <input
                type="checkbox"
                aria-label={`انتخاب ${row.fullName} در ${row.unitName}`}
                checked={Boolean(selectedDraftIds[row.id])}
                onChange={(e) => onToggleSelectOne(row.id, e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            ),
          },
        ]
      : []),
    {
      key: "unit",
      header: "واحد مقصد",
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/org-units/${row.orgUnitId}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {row.unitName}
          </Link>
          <p className="text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block">
              {row.unitCode}
            </span>
            {row.unitGenderType ? ` · ${row.unitGenderType}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "person",
      header: "پرسنل",
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/personnel/${row.personnelId}`}
            className="font-medium text-sky-800 hover:underline"
          >
            {row.fullName}
          </Link>
          <p dir="ltr" className="w-fit text-[11px] text-slate-500">
            {row.nationalCode}
          </p>
        </div>
      ),
    },
    {
      key: "role",
      header: "نقش / رشته",
      render: (row) => (
        <span>
          {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType}
        </span>
      ),
    },
    {
      key: "hours",
      header: "ساعات",
      render: (row) => (
        <span className="text-xs text-slate-700">
          موظف {numberFa.format(row.obligatedHours)} · غیرموظف{" "}
          {numberFa.format(row.nonObligatedHours)}
        </span>
      ),
    },
    {
      key: "decree",
      header: "شماره ابلاغ",
      render: (row) =>
        canEdit ? (
          <Input
            dir="ltr"
            aria-label={`شماره ابلاغ ${row.fullName}`}
            value={decreeEdits[row.id] ?? row.decreeNumber ?? ""}
            onValueChange={(value) => onDecreeEditChange(row.id, value)}
            placeholder="اختیاری"
            size="sm"
            className="w-32"
          />
        ) : (
          <span dir="ltr" className="inline-block text-xs text-slate-600">
            {row.decreeNumber ?? "—"}
          </span>
        ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "اقدام",
            render: (row: DraftAssignmentRow) => (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="filled"
                  size="sm"
                  disabled={pending}
                  onClick={() => onPromote([row.id])}
                >
                  نهایی‌سازی
                </Button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onDelete(row)}
                  title="حذف پیش‌نویس"
                  aria-label={`حذف پیش‌نویس ${row.fullName}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <section aria-label="پیش‌نویس‌های ابلاغ" className="space-y-3">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={draftSearch}
            onValueChange={onDraftSearchChange}
            placeholder="جستجو در پیش‌نویس‌ها…"
            size="md"
            clearable={false}
            className="w-full sm:w-64"
          />
          {canEdit && filteredDraftsCount > 0 ? (
            <button
              type="button"
              onClick={onToggleSelectAll}
              className="text-xs font-medium text-sky-800 hover:underline"
            >
              انتخاب همه / لغو
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <a
              href={exportHref}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-medium text-slate-700 hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              اکسل برنامه جایابی
            </a>
          ) : null}
          {canEdit ? (
            <Button
              type="button"
              variant="filled"
              size="md"
              disabled={pending || selectedIdsList.length === 0}
              onClick={() => onPromote(selectedIdsList)}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              نهایی‌سازی انتخاب‌شده‌ها ({numberFa.format(selectedIdsList.length)})
            </Button>
          ) : null}
        </div>
      </div>

      <ResponsiveDataView
        columns={draftColumns}
        rows={pagedDrafts}
        cardListLabel="پیش‌نویس‌های ابلاغ"
        getRowKey={(row) => row.id}
        emptyState="هیچ ابلاغ پیش‌نویسی برای این سال تحصیلی ثبت نشده است."
        renderCard={(row) => (
          <article className="glass-panel space-y-2 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                {canEdit ? (
                  <input
                    type="checkbox"
                    aria-label={`انتخاب ${row.fullName} در ${row.unitName}`}
                    checked={Boolean(selectedDraftIds[row.id])}
                    onChange={(e) => onToggleSelectOne(row.id, e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                ) : null}
                <div>
                  <p className="font-semibold text-slate-900">{row.fullName}</p>
                  <p className="text-[11px] text-slate-500">
                    {row.unitName} ·{" "}
                    {row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType]}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                {hoursFa(row.totalHours)}
              </span>
            </div>
            {canEdit ? (
              <Input
                dir="ltr"
                aria-label={`شماره ابلاغ ${row.fullName}`}
                value={decreeEdits[row.id] ?? row.decreeNumber ?? ""}
                onValueChange={(value) => onDecreeEditChange(row.id, value)}
                placeholder="شماره ابلاغ (اختیاری)"
                size="sm"
              />
            ) : row.decreeNumber ? (
              <p className="text-[11px] text-slate-500">
                شماره ابلاغ:{" "}
                <span dir="ltr" className="inline-block">
                  {row.decreeNumber}
                </span>
              </p>
            ) : null}
            {canEdit ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="filled"
                  size="sm"
                  disabled={pending}
                  onClick={() => onPromote([row.id])}
                >
                  نهایی‌سازی
                </Button>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  disabled={pending}
                  onClick={() => onDelete(row)}
                >
                  حذف
                </Button>
              </div>
            ) : null}
          </article>
        )}
      />

      <ClientPagination
        page={page}
        totalItems={filteredDraftsCount}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
