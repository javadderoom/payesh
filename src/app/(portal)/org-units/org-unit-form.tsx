"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizeDigits } from "@/core/normalization";
import {
  createOrgUnitAction,
  updateOrgUnitAction,
  type OrgUnitFormState,
} from "./actions";

export interface OrgUnitFormData {
  id: string;
  unitCode: string;
  parentUnitCode: string | null;
  name: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  province: string | null;
  district: string | null;
  educationLevel: string | null;
  modality: string | null;
  genderType: string | null;
  shiftType: string | null;
  subShiftType: string | null;
  locationType: string | null;
  annexStatus: string | null;
  governanceType: string | null;
  schoolGrade: number | null;
  complexType: string | null;
  activityStatus: string | null;
  isActive: boolean;
  postalCode: string | null;
  phone: string | null;
  address: string | null;
  studentCountTotal: number;
  studentCount: number;
  dormStudentCount: number;
  inclusiveStudentCount: number;
  labCount: number;
  workshopCount: number;
  siteComputerCount: number;
  kitchenCount: number;
  diningHallCount: number;
  janitorRoomCount: number;
}

export interface OrgUnitFormProps {
  mode: "create" | "edit";
  unit?: OrgUnitFormData;
}

const UNIT_TYPE_ITEMS = [
  { value: "school", label: "مدرسه" },
  { value: "admin_unit", label: "واحد اداری" },
];

const ACTIVE_ITEMS = [
  { value: "true", label: "فعال" },
  { value: "false", label: "غیرفعال" },
];

const GOVERNANCE_ITEMS = [
  { value: "", label: "نامشخص" },
  { value: "دولتی", label: "دولتی" },
  { value: "غیردولتی", label: "غیردولتی" },
];

const GENDER_ITEMS = [
  { value: "", label: "نامشخص" },
  { value: "پسرانه", label: "پسرانه" },
  { value: "دخترانه", label: "دخترانه" },
  { value: "مختلط", label: "مختلط" },
];

const LOCATION_ITEMS = [
  { value: "", label: "نامشخص" },
  { value: "داخلی-شهری", label: "داخلی-شهری" },
  { value: "داخلی-روستایی", label: "داخلی-روستایی" },
];

const COUNT_FIELDS: ReadonlyArray<readonly [string, string, number]> = [
  ["studentCount", "دانش‌آموز واحد", 100000],
  ["studentCountTotal", "دانش‌آموز کل", 100000],
  ["dormStudentCount", "دانش‌آموز خوابگاهی", 100000],
  ["inclusiveStudentCount", "دانش‌آموز تلفیقی", 100000],
  ["labCount", "تعداد آزمایشگاه", 100000],
  ["workshopCount", "تعداد کارگاه", 100000],
  ["siteComputerCount", "تعداد کامپیوتر سایت", 100000],
  ["kitchenCount", "تعداد آشپزخانه", 100000],
  ["diningHallCount", "تعداد سلف سرویس", 100000],
  ["janitorRoomCount", "تعداد اتاق سرایداری", 100000],
  ["schoolGrade", "درجه مدرسه", 10],
];

const labelClass = "text-[13px] font-medium text-slate-700";

function validateOrgUnitForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  const name = str("name");
  if (!name) {
    errors.name = "نام واحد سازمانی الزامی است.";
  } else if (name.length < 2) {
    errors.name = "نام واحد سازمانی باید حداقل ۲ کاراکتر باشد.";
  }

  const unitType = str("unitType") || "school";
  const unitCode = str("unitCode");
  if (unitType === "school" && !unitCode) {
    errors.unitCode = "کد رسمی واحد برای مدارس الزامی است.";
  }

  const postalCode = normalizeDigits(str("postalCode")).replace(/\D/g, "");
  if (str("postalCode") && !/^\d{10}$/.test(postalCode)) {
    errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
  }

  for (const [key, label, max] of COUNT_FIELDS) {
    const raw = normalizeDigits(str(key));
    if (!raw) continue;
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 0 || num > max) {
      errors[key] = `${label} باید عدد صحیح بین ۰ تا ${max} باشد.`;
    }
  }

  return errors;
}

function mapServerOrgUnitError(message: string): Record<string, string> {
  if (message.includes("کد پستی")) return { postalCode: message };
  if (message.includes("نام واحد")) return { name: message };
  if (message.includes("کد")) return { unitCode: message };
  return {};
}

function TextField({
  label,
  name,
  error,
  onClearError,
  ...props
}: ComponentProps<typeof Input> & {
  label: string;
  name: string;
  error?: string;
  onClearError?: (name: string) => void;
}) {
  const errId = error ? `${name}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1.5">
        <span className={labelClass}>{label}</span>
        <Input
          name={name}
          size="lg"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errId}
          onValueChange={() => onClearError?.(name)}
          {...props}
        />
      </label>
      <FieldError id={errId} message={error} />
    </div>
  );
}

function NumberField({
  label,
  name,
  defaultValue,
  max = 100000,
  error,
  onClearError,
}: {
  label: string;
  name: string;
  defaultValue?: number | null;
  max?: number;
  error?: string;
  onClearError?: (name: string) => void;
}) {
  const errId = error ? `${name}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1.5">
        <span className={labelClass}>{label}</span>
        <Input
          name={name}
          type="number"
          min={0}
          max={max}
          step={1}
          dir="ltr"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errId}
          onValueChange={() => onClearError?.(name)}
          defaultValue={
            defaultValue !== null && defaultValue !== undefined
              ? String(defaultValue)
              : ""
          }
          size="lg"
        />
      </label>
      <FieldError id={errId} message={error} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
      {children}
    </section>
  );
}

/** Shared create/edit form for schools and administrative units. */
export function OrgUnitForm({ mode, unit }: OrgUnitFormProps) {
  const action = mode === "edit" ? updateOrgUnitAction : createOrgUnitAction;
  const [state, formAction, pending] = useActionState<OrgUnitFormState, FormData>(
    action,
    { ok: false }
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearError(name: string) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  useEffect(() => {
    if (!state.error) return;
    const mapped = mapServerOrgUnitError(state.error);
    if (Object.keys(mapped).length > 0) {
      setFieldErrors(mapped);
    } else {
      toast.error(state.error);
    }
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const errors = validateOrgUnitForm(data);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstKey = Object.keys(errors)[0];
      const firstEl = form.querySelector<HTMLElement>(`[name="${firstKey}"]`);
      firstEl?.focus();
      toast.error("لطفاً خطاهای مشخص‌شده در فرم را اصلاح کنید.");
      return;
    }
    setFieldErrors({});
    startTransition(() => {
      formAction(data);
    });
  }

  const cancelHref =
    mode === "edit" && unit ? `/org-units/${unit.id}` : "/org-units";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {mode === "edit" && unit ? (
        <input type="hidden" name="id" value={unit.id} />
      ) : null}

      <Section title="هویت و نوع واحد">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="کد واحد"
            name="unitCode"
            dir="ltr"
            defaultValue={unit?.unitCode ?? ""}
            placeholder="مثلاً 28000503"
            error={fieldErrors.unitCode}
            onClearError={clearError}
          />
          <TextField
            label="نام واحد"
            name="name"
            defaultValue={unit?.name ?? ""}
            placeholder="نام کامل مدرسه یا واحد"
            error={fieldErrors.name}
            onClearError={clearError}
          />
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>نوع واحد</span>
            <Select
              name="unitType"
              items={UNIT_TYPE_ITEMS}
              defaultValue={unit?.unitType ?? "school"}
              size="lg"
            />
          </label>
          <TextField
            label="نوع فرعی"
            name="unitSubtype"
            defaultValue={unit?.unitSubtype ?? ""}
            placeholder="مثلاً مدرسه، مجتمع آموزشی"
            error={fieldErrors.unitSubtype}
            onClearError={clearError}
          />
          <TextField
            label="کد واحد مادر"
            name="parentUnitCode"
            dir="ltr"
            defaultValue={unit?.parentUnitCode ?? ""}
            placeholder="مثلاً 1286"
            error={fieldErrors.parentUnitCode}
            onClearError={clearError}
          />
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>وضعیت فعالیت</span>
            <Select
              name="isActive"
              items={ACTIVE_ITEMS}
              defaultValue={unit?.isActive === false ? "false" : "true"}
              size="lg"
            />
          </label>
        </ResponsiveFormGrid>
      </Section>

      <Section title="مشخصات آموزشی و سازمانی">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="دوره تحصیلی"
            name="educationLevel"
            defaultValue={unit?.educationLevel ?? ""}
            placeholder="مثلاً ابتدایی"
          />
          <TextField
            label="شیوه / حالت"
            name="modality"
            defaultValue={unit?.modality ?? ""}
            placeholder="مثلاً عادی، راه دور"
          />
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>نوع اداره</span>
            <Select
              name="governanceType"
              items={GOVERNANCE_ITEMS}
              defaultValue={unit?.governanceType ?? ""}
              size="lg"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>جنسیت</span>
            <Select
              name="genderType"
              items={GENDER_ITEMS}
              defaultValue={unit?.genderType ?? ""}
              size="lg"
            />
          </label>
          <TextField
            label="نوبت"
            name="shiftType"
            defaultValue={unit?.shiftType ?? ""}
            placeholder="مثلاً اول"
          />
          <TextField
            label="زیرنوبت"
            name="subShiftType"
            defaultValue={unit?.subShiftType ?? ""}
            placeholder="مثلاً ثابت صبح"
          />
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>محل استقرار</span>
            <Select
              name="locationType"
              items={LOCATION_ITEMS}
              defaultValue={unit?.locationType ?? ""}
              size="lg"
            />
          </label>
          <TextField
            label="وضعیت ضمیمه"
            name="annexStatus"
            defaultValue={unit?.annexStatus ?? ""}
            placeholder="مثلاً مستقل، ضمیمه دارد"
          />
          <TextField
            label="نوع مجتمع"
            name="complexType"
            defaultValue={unit?.complexType ?? ""}
            placeholder="مثلاً غیر مجتمع"
          />
          <NumberField
            label="درجه مدرسه"
            name="schoolGrade"
            defaultValue={unit?.schoolGrade}
            max={10}
            error={fieldErrors.schoolGrade}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="تماس و نشانی">
        <ResponsiveFormGrid>
          <TextField
            label="استان"
            name="province"
            defaultValue={unit?.province ?? ""}
          />
          <TextField
            label="منطقه"
            name="district"
            defaultValue={unit?.district ?? ""}
          />
          <TextField
            label="تلفن"
            name="phone"
            dir="ltr"
            defaultValue={unit?.phone ?? ""}
            placeholder="01144662211"
          />
          <TextField
            label="کد پستی"
            name="postalCode"
            dir="ltr"
            defaultValue={unit?.postalCode ?? ""}
            placeholder="10 رقم"
            error={fieldErrors.postalCode}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>نشانی</span>
          <textarea
            name="address"
            rows={2}
            defaultValue={unit?.address ?? ""}
            className="rounded-xl border border-white/60 bg-white/55 px-3 py-2 text-sm text-slate-800 outline-none backdrop-blur transition-colors placeholder:text-slate-400 focus:border-sky-400"
          />
        </label>
      </Section>

      <Section title="آمار دانش‌آموزان و فضاها">
        <ResponsiveFormGrid columns={3}>
          <NumberField
            label="دانش‌آموز واحد"
            name="studentCount"
            defaultValue={unit?.studentCount}
            error={fieldErrors.studentCount}
            onClearError={clearError}
          />
          <NumberField
            label="دانش‌آموز کل (با ضمائم)"
            name="studentCountTotal"
            defaultValue={unit?.studentCountTotal}
            error={fieldErrors.studentCountTotal}
            onClearError={clearError}
          />
          <NumberField
            label="دانش‌آموز خوابگاهی"
            name="dormStudentCount"
            defaultValue={unit?.dormStudentCount}
            error={fieldErrors.dormStudentCount}
            onClearError={clearError}
          />
          <NumberField
            label="دانش‌آموز تلفیقی"
            name="inclusiveStudentCount"
            defaultValue={unit?.inclusiveStudentCount}
            error={fieldErrors.inclusiveStudentCount}
            onClearError={clearError}
          />
          <NumberField
            label="آزمایشگاه"
            name="labCount"
            defaultValue={unit?.labCount}
            error={fieldErrors.labCount}
            onClearError={clearError}
          />
          <NumberField
            label="کارگاه"
            name="workshopCount"
            defaultValue={unit?.workshopCount}
            error={fieldErrors.workshopCount}
            onClearError={clearError}
          />
          <NumberField
            label="کامپیوتر سایت"
            name="siteComputerCount"
            defaultValue={unit?.siteComputerCount}
            error={fieldErrors.siteComputerCount}
            onClearError={clearError}
          />
          <NumberField
            label="آشپزخانه"
            name="kitchenCount"
            defaultValue={unit?.kitchenCount}
            error={fieldErrors.kitchenCount}
            onClearError={clearError}
          />
          <NumberField
            label="سلف سرویس"
            name="diningHallCount"
            defaultValue={unit?.diningHallCount}
            error={fieldErrors.diningHallCount}
            onClearError={clearError}
          />
          <NumberField
            label="اتاق سرایداری"
            name="janitorRoomCount"
            defaultValue={unit?.janitorRoomCount}
            error={fieldErrors.janitorRoomCount}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
      </Section>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="filled" size="lg" loading={pending}>
          {mode === "edit" ? "ذخیره تغییرات" : "ثبت واحد"}
        </Button>
        <Link
          href={cancelHref}
          className="inline-flex min-h-10 items-center rounded-xl px-4 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
        >
          انصراف
        </Link>
      </div>
    </form>
  );
}
