"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { DeleteNeedButton } from "./need-row-actions";

const numberFa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const hoursFa = (value: number) => `${numberFa.format(value)} ساعت`;

export interface BalanceNeedDetail {
  id: string;
  roleType: string;
  positionTitle: string | null;
  externalKey: string | null;
  requiredHours: number;
  requiredHeadcount: number | null;
  notes: string | null;
}

export interface OrgUnitBalanceItem {
  key: string;
  roleType: string;
  disciplineName: string | null;
  needsList: BalanceNeedDetail[];
  requiredHours: number;
  requiredHeadcount: number | null;
  activeObligatedHours: number;
  activeNonObligatedHours: number;
  activeTotalHours: number;
  draftHours: number;
  balanceHours: number;
  status: "shortage" | "surplus" | "balanced";
}

function StatusBadge({ status }: { status: OrgUnitBalanceItem["status"] }) {
  if (status === "shortage") {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/80">
        کمبود
      </span>
    );
  }
  if (status === "surplus") {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
        مازاد
      </span>
    );
  }
  return (
    <span className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80">
      تراز
    </span>
  );
}

function SignedHours({ value }: { value: number }) {
  return (
    <span
      className={`whitespace-nowrap font-semibold ${
        value < 0 ? "text-rose-700" : value > 0 ? "text-emerald-700" : "text-slate-600"
      }`}
    >
      <span dir="ltr" className="inline-block">
        {value > 0
          ? `+${numberFa.format(value)}`
          : value < 0
            ? `−${numberFa.format(Math.abs(value))}`
            : "۰"}
      </span>{" "}
      ساعت
    </span>
  );
}

function primaryTitle(row: OrgUnitBalanceItem): string {
  return row.disciplineName ?? ROLE_TYPE_LABELS[row.roleType] ?? row.roleType;
}

function hasExtraDetails(row: OrgUnitBalanceItem): boolean {
  if (row.needsList.length > 1) return true;
  if (row.needsList.length === 1) {
    const n = row.needsList[0];
    return Boolean(n.notes || n.externalKey || n.positionTitle);
  }
  return false;
}

export interface OrgUnitBalanceTableProps {
  orgUnitId: string;
  rows: readonly OrgUnitBalanceItem[];
  hasDrafts: boolean;
  canEdit: boolean;
}

/** Compact role/discipline balance table with expandable per-need details and unambiguous row actions. */
export function OrgUnitBalanceTable({
  orgUnitId,
  rows,
  hasDrafts,
  canEdit,
}: OrgUnitBalanceTableProps) {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  if (rows.length === 0) {
    return (
      <div className="glass-panel rounded-2xl border-dashed p-8 text-center text-sm text-slate-500">
        برای این واحد هنوز نیاز ساعتی ثبت نشده است.
      </div>
    );
  }

  function toggleRow(key: string) {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const colCount = 5 + (hasDrafts ? 1 : 0) + 1;

  return (
    <>
      <div className="glass-panel glass-panel-strong hidden overflow-x-auto rounded-2xl md:block">
        <table className="w-full text-right text-sm">
          <thead className="border-b border-white/50 bg-white/35 text-xs text-slate-500">
            <tr>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                رشته / سمت
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                نیاز
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                ابلاغ فعال
              </th>
              {hasDrafts ? (
                <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                  پیش‌نویس
                </th>
              ) : null}
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                تراز
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                وضعیت
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                جزئیات / عملیات
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/45">
            {rows.map((row) => {
              const expanded = Boolean(expandedKeys[row.key]);
              const expandable = hasExtraDetails(row);
              const singleNeed = row.needsList.length === 1 ? row.needsList[0] : null;
              const title = primaryTitle(row);

              return (
                <Fragment key={row.key}>
                  <tr>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-800">{title}</span>
                        {row.needsList.length === 0 ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/70">
                            بدون نیاز اعلام‌شده
                          </span>
                        ) : row.needsList.length > 1 ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {numberFa.format(row.needsList.length)} ردیف نیاز
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle text-slate-700">
                      <span>{hoursFa(row.requiredHours)}</span>
                      {row.requiredHeadcount !== null ? (
                        <span className="ms-1.5 text-[11px] text-slate-500">
                          ({numberFa.format(row.requiredHeadcount)} نفر)
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle text-slate-700">
                      <span>{hoursFa(row.activeTotalHours)}</span>
                      {row.activeNonObligatedHours > 0 ? (
                        <span className="ms-1.5 text-[11px] text-slate-500">
                          ({numberFa.format(row.activeObligatedHours)} موظف ·{" "}
                          {numberFa.format(row.activeNonObligatedHours)} غیرموظف)
                        </span>
                      ) : null}
                    </td>
                    {hasDrafts ? (
                      <td className="whitespace-nowrap px-4 py-2.5 align-middle text-slate-700">
                        {row.draftHours > 0 ? hoursFa(row.draftHours) : "—"}
                      </td>
                    ) : null}
                    <td className="px-4 py-2.5 align-middle">
                      <SignedHours value={row.balanceHours} />
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2">
                        {expandable ? (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => toggleRow(row.key)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 text-xs font-medium text-sky-800 ring-1 ring-sky-200/80 hover:bg-sky-50"
                          >
                            جزئیات
                            {row.needsList.length > 1
                              ? ` (${numberFa.format(row.needsList.length)})`
                              : ""}
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${
                                expanded ? "rotate-180" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        ) : null}
                        {canEdit && singleNeed ? (
                          <>
                            <Link
                              href={`/org-units/${orgUnitId}?edit=${singleNeed.id}`}
                              scroll={false}
                              className="text-xs font-medium text-sky-800 hover:underline"
                            >
                              ویرایش
                            </Link>
                            <DeleteNeedButton
                              needId={singleNeed.id}
                              orgUnitId={orgUnitId}
                            />
                          </>
                        ) : !expandable ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : null}
                      </div>
                    </td>
                  </tr>

                  {expanded ? (
                    <tr>
                      <td colSpan={colCount} className="bg-slate-50/70 px-4 py-3">
                        <ul className="space-y-2">
                          {row.needsList.map((need) => (
                            <li
                              key={need.id}
                              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/90 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-800">
                                    {need.positionTitle ??
                                      ROLE_TYPE_LABELS[need.roleType] ??
                                      need.roleType}
                                  </span>
                                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                                    {hoursFa(need.requiredHours)}
                                  </span>
                                  {need.requiredHeadcount !== null ? (
                                    <span className="text-[11px] text-slate-500">
                                      {numberFa.format(need.requiredHeadcount)} نفر
                                    </span>
                                  ) : null}
                                  {need.externalKey ? (
                                    <span
                                      dir="ltr"
                                      className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500"
                                    >
                                      #{need.externalKey}
                                    </span>
                                  ) : null}
                                </div>
                                {need.notes ? (
                                  <p className="leading-5 text-slate-600">{need.notes}</p>
                                ) : null}
                              </div>
                              {canEdit ? (
                                <div className="flex shrink-0 items-center gap-2">
                                  <Link
                                    href={`/org-units/${orgUnitId}?edit=${need.id}`}
                                    scroll={false}
                                    className="text-xs font-medium text-sky-800 hover:underline"
                                  >
                                    ویرایش
                                  </Link>
                                  <DeleteNeedButton
                                    needId={need.id}
                                    orgUnitId={orgUnitId}
                                  />
                                </div>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul
        className="grid grid-cols-1 gap-3 md:hidden"
        aria-label="نیاز و تراز ساعتی واحد"
      >
        {rows.map((row) => {
          const expanded = Boolean(expandedKeys[row.key]);
          const expandable = hasExtraDetails(row);
          const singleNeed = row.needsList.length === 1 ? row.needsList[0] : null;
          const title = primaryTitle(row);

          return (
            <li key={row.key}>
              <article className="glass-panel space-y-2 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">{title}</p>
                    {row.needsList.length === 0 ? (
                      <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/70">
                        بدون نیاز اعلام‌شده
                      </span>
                    ) : row.needsList.length > 1 ? (
                      <span className="text-[11px] text-slate-500">
                        {numberFa.format(row.needsList.length)} ردیف نیاز
                      </span>
                    ) : null}
                  </div>
                  <StatusBadge status={row.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                  <div>
                    <span className="block text-[10px] text-slate-400">نیاز</span>
                    {hoursFa(row.requiredHours)}
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">ابلاغ فعال</span>
                    {hoursFa(row.activeTotalHours)}
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">تراز</span>
                    <SignedHours value={row.balanceHours} />
                  </div>
                </div>

                {expandable || (canEdit && singleNeed) ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    {expandable ? (
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => toggleRow(row.key)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800"
                      >
                        جزئیات
                        {row.needsList.length > 1
                          ? ` (${numberFa.format(row.needsList.length)})`
                          : ""}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            expanded ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    ) : (
                      <span />
                    )}
                    {canEdit && singleNeed ? (
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/org-units/${orgUnitId}?edit=${singleNeed.id}`}
                          scroll={false}
                          className="text-xs font-medium text-sky-800 hover:underline"
                        >
                          ویرایش
                        </Link>
                        <DeleteNeedButton
                          needId={singleNeed.id}
                          orgUnitId={orgUnitId}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {expanded ? (
                  <ul className="space-y-2 border-t border-slate-100 pt-2">
                    {row.needsList.map((need) => (
                      <li
                        key={need.id}
                        className="space-y-1 rounded-xl bg-white/80 p-2.5 text-xs ring-1 ring-slate-200/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">
                            {need.positionTitle ??
                              ROLE_TYPE_LABELS[need.roleType] ??
                              need.roleType}
                          </span>
                          <span className="text-[11px] text-sky-800">
                            {hoursFa(need.requiredHours)}
                          </span>
                        </div>
                        {need.externalKey ? (
                          <p dir="ltr" className="w-fit text-[10px] text-slate-400">
                            #{need.externalKey}
                          </p>
                        ) : null}
                        {need.notes ? (
                          <p className="leading-5 text-slate-600">{need.notes}</p>
                        ) : null}
                        {canEdit ? (
                          <div className="flex items-center gap-2 pt-1">
                            <Link
                              href={`/org-units/${orgUnitId}?edit=${need.id}`}
                              scroll={false}
                              className="text-xs font-medium text-sky-800 hover:underline"
                            >
                              ویرایش
                            </Link>
                            <DeleteNeedButton
                              needId={need.id}
                              orgUnitId={orgUnitId}
                            />
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
