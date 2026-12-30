"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import type { RejectedHrPersonnelRow } from "@/modules/ingestion/parsers/hr-personnel";
import {
  personnelImportAction,
  type PersonnelImportActionState,
} from "./actions";

const numberFa = new Intl.NumberFormat("fa-IR");
const initialState: PersonnelImportActionState = { ok: false };

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass-inset rounded-xl px-3 py-2 text-center">
      <p className="text-lg font-bold text-slate-900">{numberFa.format(value)}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

function RejectedList({
  rows,
  corrections,
  onCorrectionChange,
}: {
  rows: readonly RejectedHrPersonnelRow[];
  corrections: Record<string, string>;
  onCorrectionChange: (rowNumber: number, code: string) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-[13px] font-semibold text-slate-800">
        ردیف‌های نیازمند اصلاح ({numberFa.format(rows.length)})
      </h3>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.rowNumber} className="glass-inset rounded-xl p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800">
                  {row.fullName || "بدون نام"}
                </p>
                <p className="text-[11px] text-slate-500">
                  ردیف {numberFa.format(row.rowNumber)} · پرسنلی:{" "}
                  <span dir="ltr" className="inline-block">
                    {row.personnelCode ?? "—"}
                  </span>{" "}
                  · کد ملی فعلی:{" "}
                  <span dir="ltr" className="inline-block">
                    {row.rawNationalCode ?? "—"}
                  </span>
                </p>
                <p className="text-[11px] text-amber-700">{row.reason}</p>
              </div>
              <label className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-600">کد ملی درست</span>
                <div className="w-32">
                  <Input
                    value={corrections[String(row.rowNumber)] ?? ""}
                    onValueChange={(code) =>
                      onCorrectionChange(row.rowNumber, code)
                    }
                    size="sm"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="0012345679"
                    aria-label={`کد ملی اصلاح‌شده ردیف ${row.rowNumber}`}
                  />
                </div>
              </label>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-[11px] leading-5 text-slate-500">
        کد ملی را وارد کنید و بعد دکمه ورود را بزنید؛ ردیف اصلاح‌شده در همان
        ورود ثبت می‌شود.
      </p>
    </div>
  );
}

export function PersonnelImportForm() {
  const [state, formAction, pending] = useActionState(
    personnelImportAction,
    initialState
  );

  const preview = state.preview;
  const outcome = state.outcome;
  // After an import, only the rows that still failed are worth correcting.
  const rejectedRows = outcome ? outcome.rejected : (preview?.rejected ?? []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  // Corrections live in React state, not only in the inputs: a corrected row
  // leaves the rejected list after the next preview, and its input with it.
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const error = localError ?? state.error;

  function setCorrection(rowNumber: number, code: string) {
    setCorrections((prev) => ({ ...prev, [String(rowNumber)]: code }));
  }

  // React resets a form after its action, which would clear the chosen file
  // before the import step. Handling the submit here keeps the file, and the
  // pressed button still names the step in the FormData.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fileInputRef.current?.files?.[0]) {
      setLocalError("فایلی انتخاب نشده است.");
      return;
    }
    setLocalError(null);
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLElement | null;
    const data = new FormData(event.currentTarget, submitter ?? undefined);
    for (const [rowNumber, code] of Object.entries(corrections)) {
      const trimmed = code.trim();
      if (trimmed) data.set(`correction_${rowNumber}`, trimmed);
    }
    if (!data.get("step")) data.set("step", "preview");
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <section className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            فایل کارمندان
          </span>
          <input
            ref={fileInputRef}
            type="file"
            name="file"
            accept=".csv,.xls,.xlsx"
            aria-label="فایل کارمندان"
            onChange={(event) => {
              setFileName(event.target.files?.[0]?.name ?? null);
              // A correction belongs to one file's rows.
              setCorrections({});
              setLocalError(null);
            }}
            className="sr-only"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="glass"
              size="md"
              onClick={() => fileInputRef.current?.click()}
            >
              انتخاب فایل
            </Button>
            <span
              dir="auto"
              className="min-w-0 flex-1 truncate text-xs text-slate-600"
            >
              {fileName ?? "هیچ فایلی انتخاب نشده (CSV، XLS یا XLSX)"}
            </span>
          </div>
        </div>
        <p className="text-[11px] leading-5 text-slate-500">
          ستون‌ها باید همان خروجی سامانه وزارتی باشند (نام، نام خانوادگی، کد
          ملی، شماره پرسنلی و...). حداکثر حجم: ۱۰ مگابایت.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            name="step"
            value="preview"
            variant="filled"
            size="lg"
            loading={pending && !preview && !outcome}
          >
            بررسی فایل
          </Button>
          {preview && preview.accepted > 0 ? (
            <Button
              type="submit"
              name="step"
              value="import"
              variant="glass"
              size="lg"
              loading={pending && Boolean(preview)}
            >
              ورود {numberFa.format(preview.accepted)} نفر
            </Button>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-red-200/70"
          >
            {error}
          </p>
        ) : null}
      </section>

      {preview ? (
        <section
          aria-label="پیش‌نمایش ورود"
          className="glass-panel space-y-3 rounded-2xl p-4"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="ردیف فایل" value={preview.totalRows} />
            <Stat label="قابل ورود" value={preview.accepted} />
            <Stat label="کارمند جدید" value={preview.newCount} />
            <Stat label="موجود (به‌روزرسانی)" value={preview.existingCount} />
          </div>

          {preview.warnings.length > 0 ? (
            <details className="glass-inset rounded-xl px-3 py-2">
              <summary className="cursor-pointer text-[13px] font-medium text-slate-700">
                هشدارهای داده ({numberFa.format(preview.warnings.length)} نوع)
              </summary>
              <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                {preview.warnings.map((warning) => (
                  <li key={warning.message}>
                    {warning.message}: {numberFa.format(warning.count)} مورد
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {!outcome ? (
            rejectedRows.length > 0 ? (
              <RejectedList
                rows={rejectedRows}
                corrections={corrections}
                onCorrectionChange={setCorrection}
              />
            ) : (
              <p className="text-xs text-emerald-700">
                همه ردیف‌های فایل سالم‌اند.
              </p>
            )
          ) : null}
        </section>
      ) : null}

      {outcome ? (
        <section
          aria-label="نتیجه ورود"
          className="glass-panel space-y-3 rounded-2xl p-4"
        >
          <h2 className="text-sm font-semibold text-slate-800">
            نتیجه آخرین ورود
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="کارمند جدید" value={outcome.inserted} />
            <Stat label="به‌روزرسانی" value={outcome.updated} />
            <Stat label="بدون تغییر" value={outcome.skipped} />
            <Stat label="ثبت‌نشده" value={outcome.rejected.length} />
          </div>
          <Link
            href="/personnel"
            className="inline-flex text-xs font-medium text-sky-800 hover:underline"
          >
            مشاهده فهرست پرسنل
          </Link>

          {rejectedRows.length > 0 ? (
            <RejectedList
              rows={rejectedRows}
              corrections={corrections}
              onCorrectionChange={setCorrection}
            />
          ) : null}
        </section>
      ) : null}
    </form>
  );
}
