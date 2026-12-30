"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "glisse";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { orgUnitImportAction, type OrgUnitImportActionState } from "./actions";

const numberFa = new Intl.NumberFormat("fa-IR");
const initialState: OrgUnitImportActionState = { ok: false };

const SCOPE_ITEMS = [
  { value: "all", label: "همه واحدها (فعال و غیرفعال)" },
  { value: "active_only", label: "فقط واحدهای فعال" },
];

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass-inset rounded-xl px-3 py-2 text-center">
      <p className="text-lg font-bold text-slate-900">{numberFa.format(value)}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

export interface OrgUnitImportFormProps {
  academicYears: readonly { id: string; code: string; title: string; isCurrent: boolean }[];
}

export function OrgUnitImportForm({ academicYears }: OrgUnitImportFormProps) {
  const [state, formAction, pending] = useActionState(
    orgUnitImportAction,
    initialState
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [skipZeroHours, setSkipZeroHours] = useState(true);
  const [includeAssignments, setIncludeAssignments] = useState(true);

  const defaultYearId =
    academicYears.find((y) => y.isCurrent)?.id ?? academicYears[0]?.id ?? "";
  const yearItems = academicYears.map((y) => ({
    value: y.id,
    label: `${y.title} (${y.code})`,
  }));

  const preview = state.preview;
  const outcome = state.outcome;
  const error = localError ?? state.error;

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
    data.set("skipZeroHours", skipZeroHours ? "true" : "false");
    data.set("includeAssignments", includeAssignments ? "true" : "false");
    if (!data.get("step")) data.set("step", "preview");
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <section className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            فایل JSON خروجی سامانه وزارتی
          </span>
          <input
            ref={fileInputRef}
            type="file"
            name="file"
            accept=".json,application/json"
            aria-label="فایل واحدهای سازمانی"
            onChange={(event) => {
              setFileName(event.target.files?.[0]?.name ?? null);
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
              {fileName ?? "هیچ فایلی انتخاب نشده (org-units-raw.json یا all-units-full.json)"}
            </span>
          </div>
        </div>

        <ResponsiveFormGrid>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              سال تحصیلی (برای تراز و ابلاغ‌ها)
            </span>
            <Select
              name="academicYearId"
              items={yearItems}
              defaultValue={defaultYearId}
              size="lg"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              دامنه ورود واحدها
            </span>
            <Select
              name="scope"
              items={SCOPE_ITEMS}
              defaultValue="all"
              size="lg"
            />
          </label>
        </ResponsiveFormGrid>

        <div className="flex flex-wrap gap-4 pt-1 text-[13px] text-slate-700">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={skipZeroHours}
              onChange={(e) => setSkipZeroHours(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-700"
            />
            نادیده‌گرفتن ردیف‌های اصلاح‌شده ۰ ساعته
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeAssignments}
              onChange={(e) => setIncludeAssignments(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-700"
            />
            ورود ابلاغ‌های پرسنل منطبق‌شده
          </label>
        </div>

        <p className="text-[11px] leading-5 text-slate-500">
          ترتیب پیشنهادی: ابتدا فایل <code>org-units-raw.json</code> (مشخصات کامل واحدها) و
          سپس <code>all-units-full.json</code> (نیاز ساعت و ابلاغ‌ها) را وارد کنید. حداکثر حجم: ۱۰ مگابایت.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            name="step"
            value="preview"
            variant="filled"
            size="lg"
            loading={pending}
          >
            پیش‌نمایش
          </Button>
          {preview ? (
            <Button
              type="submit"
              name="step"
              value="import"
              variant="glass"
              size="lg"
              loading={pending}
            >
              تأیید و ورود به سامانه
            </Button>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200/70"
          >
            {error}
          </p>
        ) : null}
      </section>

      {preview ? (
        <section
          aria-label="پیش‌نمایش ورود واحدها"
          className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">
              نتیجه پیش‌نمایش
            </h2>
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700">
              {preview.format === "org_units_raw"
                ? "فهرست کامل واحدها (org-units-raw)"
                : "گزارش جامع تراز و ابلاغ‌ها (all-units-full)"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="کل واحدها" value={preview.totalUnits} />
            <Stat label="واحد جدید" value={preview.newUnitsCount} />
            <Stat label="واحد موجود" value={preview.existingUnitsCount} />
            <Stat label="نیاز ساعت قابل ورود" value={preview.acceptedNeedRows} />
            {preview.format === "units_full" ? (
              <>
                <Stat label="نیاز ۰ ساعته ردشده" value={preview.skippedZeroNeedRows} />
                <Stat label="ابلاغ منطبق‌شده" value={preview.matchedSignifRows} />
                <Stat label="ابلاغ بدون پرسنل" value={preview.unmatchedSignifRows} />
                <Stat
                  label="ابلاغ بدون شماره پرسنلی"
                  value={preview.missingPersonnelCodeSignifRows}
                />
              </>
            ) : null}
          </div>

          {preview.warnings.length > 0 ? (
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-amber-800">هشدارها</h3>
              <ul className="space-y-1 text-xs text-amber-700">
                {preview.warnings.map((w) => (
                  <li key={w.message}>
                    {w.message} ({numberFa.format(w.count)})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.unmatchedPersonnelSample.length > 0 ? (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-700">
                نمونه ابلاغ‌های بدون تطبیق (حداکثر ۲۰ مورد)
              </h3>
              <ul className="grid gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                {preview.unmatchedPersonnelSample.map((item, idx) => (
                  <li
                    key={`${item.unitCode}-${item.personnelCode}-${idx}`}
                    className="glass-inset rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-800">
                      {item.fullName}
                    </span>{" "}
                    · واحد{" "}
                    <span dir="ltr" className="inline-block">
                      {item.unitCode}
                    </span>{" "}
                    · پرسنلی{" "}
                    <span dir="ltr" className="inline-block">
                      {item.personnelCode}
                    </span>{" "}
                    ·{" "}
                    <span className="text-amber-700">
                      {item.reason === "missing_personnel_code"
                        ? "شماره پرسنلی ندارد"
                        : "پرسنل یافت نشد"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {outcome ? (
        <section
          aria-label="گزارش نهایی ورود"
          className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-emerald-800">
              ورود با موفقیت انجام شد
            </h2>
            <Link
              href="/org-units"
              className="text-xs font-medium text-sky-800 hover:underline"
            >
              مشاهده فهرست واحدها
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="واحد جدید" value={outcome.unitsInserted} />
            <Stat label="واحد به‌روزشده" value={outcome.unitsUpdated} />
            <Stat label="نیاز جدید" value={outcome.needsInserted} />
            <Stat label="نیاز به‌روزشده" value={outcome.needsUpdated} />
            <Stat label="ابلاغ جدید" value={outcome.assignmentsInserted} />
            <Stat label="ابلاغ به‌روزشده" value={outcome.assignmentsUpdated} />
            <Stat label="ابلاغ بدون پرسنل" value={outcome.assignmentsUnmatched} />
            <Stat
              label="ابلاغ بدون شماره پرسنلی"
              value={outcome.assignmentsMissingPersonnelCode}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            شناسه اجرا:{" "}
            <span dir="ltr" className="inline-block">
              {outcome.runId}
            </span>
          </p>
        </section>
      ) : null}
    </form>
  );
}
