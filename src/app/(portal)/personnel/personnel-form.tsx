"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { parseJalaliDate } from "@/core/jalali";
import {
  normalizeDigits,
  normalizePersianText,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";
import { buildSelectOptionsWithCurrent } from "@/modules/catalogs/categories";
import {
  createPersonnelAction,
  updatePersonnelAction,
  type PersonnelFormState,
} from "./actions";

/** The master fields the edit page prefills from a personnel profile. */
export interface PersonnelFormPerson {
  id: string;
  nationalCode: string;
  personnelCode: string | null;
  firstName: string;
  lastName: string;
  fatherName: string | null;
  gender: string | null;
  birthDate: Date | null;
  mobile: string | null;
  phone: string | null;
  staffCategory: string;
  employmentType: string | null;
  employmentStatus: string;
  currentStatus: string | null;
  employmentState: string | null;
  payrollStatus: string | null;
  degree: string | null;
  studyField: string | null;
  occupationalCategory: string | null;
  primaryJobFamily: string | null;
  currentJobFamily: string | null;
  teachingJobFamily: string | null;
  primaryPostTitle: string | null;
  educationalPostTitle: string | null;
  primaryPositionId: string | null;
  primaryDisciplineId: string | null;
  currentDisciplineId: string | null;
  defaultObligatedHours: string | null;
  serviceYears: number | null;
  serviceMonths: number | null;
  serviceDays: number | null;
  qualifiedRoles?: readonly string[];
  qualifiedDisciplines?: readonly { id: string; name: string }[];
}

export interface PersonnelCatalogOptions {
  staff_category?: readonly { value: string; label: string }[];
  person_gender?: readonly { value: string; label: string }[];
  employment_status?: readonly { value: string; label: string }[];
  employment_type?: readonly { value: string; label: string }[];
  degree?: readonly { value: string; label: string }[];
  current_status?: readonly { value: string; label: string }[];
  employment_state?: readonly { value: string; label: string }[];
  payroll_status?: readonly { value: string; label: string }[];
  occupational_category?: readonly { value: string; label: string }[];
}

export interface PersonnelFormProps {
  mode: "create" | "edit";
  person?: PersonnelFormPerson;
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
  catalogOptions?: PersonnelCatalogOptions;
}

const labelClass = "text-[13px] font-medium text-slate-700";

function validatePersonnelForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  if (!str("firstName")) errors.firstName = "نام الزامی است.";
  if (!str("lastName")) errors.lastName = "نام خانوادگی الزامی است.";

  const nationalCode = str("nationalCode");
  if (!nationalCode) {
    errors.nationalCode = "کد ملی الزامی است.";
  } else if (!validateIranianNationalCode(nationalCode).valid) {
    errors.nationalCode = "کد ملی معتبر نیست؛ ۱۰ رقم صحیح وارد کنید.";
  }

  const mobile = str("mobile");
  if (mobile && !validateIranianMobile(mobile).valid) {
    errors.mobile = "شماره همراه معتبر نیست؛ نمونه درست: 09121234567";
  }

  const birthDate = str("birthDate");
  if (birthDate) {
    try {
      parseJalaliDate(birthDate);
    } catch {
      errors.birthDate = "تاریخ تولد شمسی معتبر نیست؛ نمونه درست: 1405/01/01";
    }
  }

  const checkRange = (key: string, label: string, max: number, integer = false) => {
    const raw = normalizeDigits(str(key));
    if (!raw) return;
    const n = Number(raw);
    if (
      Number.isNaN(n) ||
      n < 0 ||
      n > max ||
      (integer && !Number.isInteger(n))
    ) {
      errors[key] = integer
        ? `${label} باید عدد صحیح بین ۰ تا ${max} باشد.`
        : `${label} باید بین ۰ تا ${max} باشد.`;
    }
  };
  checkRange("defaultObligatedHours", "موظفی پیش‌فرض", 60);
  checkRange("serviceYears", "سال سابقه", 60, true);
  checkRange("serviceMonths", "ماه سابقه", 11, true);
  checkRange("serviceDays", "روز سابقه", 31, true);

  return errors;
}

function mapServerPersonnelError(message: string): Record<string, string> {
  if (message.includes("تاریخ تولد")) return { birthDate: message };
  if (message.includes("کد ملی")) return { nationalCode: message };
  if (message.includes("شماره پرسنلی")) return { personnelCode: message };
  if (message.includes("همراه")) return { mobile: message };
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

function SelectField({
  label,
  name,
  items,
  defaultValue,
}: {
  label: string;
  name: string;
  items: readonly { value: string; label: string }[];
  defaultValue?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <Select name={name} items={items} defaultValue={defaultValue} size="lg" />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5"
    >
      <h2 id={titleId} className="text-sm font-semibold text-slate-800">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One glass form for both registering a person and editing their master data. */
export function PersonnelForm({
  mode,
  person,
  positions,
  disciplines,
  catalogOptions,
}: PersonnelFormProps) {
  const isEdit = mode === "edit" && Boolean(person);
  const [disciplineFilter, setDisciplineFilter] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>(() => [
    ...(person?.qualifiedRoles ?? []),
  ]);
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>(
    () => (person?.qualifiedDisciplines ?? []).map((item) => item.id)
  );
  const [state, formAction, pending] = useActionState<
    PersonnelFormState,
    FormData
  >(isEdit ? updatePersonnelAction : createPersonnelAction, { ok: false });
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
    const mapped = mapServerPersonnelError(state.error);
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
    const errors = validatePersonnelForm(data);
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

  const positionItems = [
    { value: "", label: "بدون سمت پایه" },
    ...positions.map((position) => ({
      value: position.id,
      label: position.title,
    })),
  ];
  const disciplineItems = [
    { value: "", label: "بدون رشته" },
    ...disciplines.map((discipline) => ({
      value: discipline.id,
      label: discipline.name,
    })),
  ];

  const staffCategoryItems = buildSelectOptionsWithCurrent(
    catalogOptions?.staff_category?.length
      ? catalogOptions.staff_category
      : [
          { value: "school_staff", label: "کادر مدرسه" },
          { value: "admin_staff", label: "کادر اداری" },
          { value: "both", label: "هر دو" },
        ],
    person?.staffCategory ?? "school_staff"
  );
  const genderItems = buildSelectOptionsWithCurrent(
    catalogOptions?.person_gender ?? [],
    person?.gender,
    "نامشخص"
  );
  const employmentStatusItems = buildSelectOptionsWithCurrent(
    catalogOptions?.employment_status ?? [],
    person?.employmentStatus ?? "شاغل"
  );
  const employmentTypeItems = buildSelectOptionsWithCurrent(
    catalogOptions?.employment_type ?? [],
    person?.employmentType,
    "نامشخص"
  );
  const currentStatusItems = buildSelectOptionsWithCurrent(
    catalogOptions?.current_status ?? [],
    person?.currentStatus,
    "نامشخص"
  );
  const employmentStateItems = buildSelectOptionsWithCurrent(
    catalogOptions?.employment_state ?? [],
    person?.employmentState,
    "نامشخص"
  );
  const payrollStatusItems = buildSelectOptionsWithCurrent(
    catalogOptions?.payroll_status ?? [],
    person?.payrollStatus,
    "نامشخص"
  );
  const degreeItems = buildSelectOptionsWithCurrent(
    catalogOptions?.degree ?? [],
    person?.degree,
    "نامشخص"
  );
  const occupationalCategoryItems = buildSelectOptionsWithCurrent(
    catalogOptions?.occupational_category ?? [],
    person?.occupationalCategory,
    "نامشخص"
  );

  const normalizedDisciplineFilter = normalizePersianText(
    disciplineFilter
  ).toLowerCase();
  const visibleDisciplines = normalizedDisciplineFilter
    ? disciplines.filter((d) =>
        d.name.toLowerCase().includes(normalizedDisciplineFilter)
      )
    : disciplines;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {isEdit && person ? (
        <input type="hidden" name="personnelId" value={person.id} />
      ) : null}

      <Section title="هویت فردی">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="نام"
            name="firstName"
            defaultValue={person?.firstName ?? ""}
            error={fieldErrors.firstName}
            onClearError={clearError}
          />
          <TextField
            label="نام خانوادگی"
            name="lastName"
            defaultValue={person?.lastName ?? ""}
            error={fieldErrors.lastName}
            onClearError={clearError}
          />
          <TextField
            label="کد ملی"
            name="nationalCode"
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            defaultValue={person?.nationalCode ?? ""}
            error={fieldErrors.nationalCode}
            onClearError={clearError}
          />
          <TextField
            label="شماره پرسنلی"
            name="personnelCode"
            dir="ltr"
            inputMode="numeric"
            defaultValue={person?.personnelCode ?? ""}
            error={fieldErrors.personnelCode}
            onClearError={clearError}
          />
          <TextField
            label="نام پدر"
            name="fatherName"
            defaultValue={person?.fatherName ?? ""}
          />
          <SelectField
            label="جنسیت"
            name="gender"
            items={genderItems}
            defaultValue={person?.gender ?? ""}
          />
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="birthDate"
              name="birthDate"
              label="تاریخ تولد (شمسی)"
              value={person?.birthDate ?? null}
            />
            <FieldError id="birthDate-error" message={fieldErrors.birthDate} />
          </div>
          <TextField
            label="شماره همراه"
            name="mobile"
            dir="ltr"
            inputMode="tel"
            placeholder="09121234567"
            defaultValue={person?.mobile ?? ""}
            error={fieldErrors.mobile}
            onClearError={clearError}
          />
          <TextField
            label="تلفن ثابت"
            name="phone"
            dir="ltr"
            inputMode="tel"
            defaultValue={person?.phone ?? ""}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="وضعیت استخدامی">
        <ResponsiveFormGrid columns={3}>
          <SelectField
            label="نوع کادر"
            name="staffCategory"
            items={staffCategoryItems}
            defaultValue={person?.staffCategory ?? "school_staff"}
          />
          <SelectField
            label="وضعیت اشتغال"
            name="employmentStatus"
            items={employmentStatusItems}
            defaultValue={person?.employmentStatus ?? "شاغل"}
          />
          <SelectField
            label="نوع استخدام"
            name="employmentType"
            items={employmentTypeItems}
            defaultValue={person?.employmentType ?? ""}
          />
          <SelectField
            label="وضعیت جاری"
            name="currentStatus"
            items={currentStatusItems}
            defaultValue={person?.currentStatus ?? ""}
          />
          <SelectField
            label="حالت اشتغال"
            name="employmentState"
            items={employmentStateItems}
            defaultValue={person?.employmentState ?? ""}
          />
          <SelectField
            label="وضعیت حقوق‌بگیری"
            name="payrollStatus"
            items={payrollStatusItems}
            defaultValue={person?.payrollStatus ?? ""}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="تحصیلات و تخصص">
        <ResponsiveFormGrid columns={3}>
          <SelectField
            label="مدرک تحصیلی"
            name="degree"
            items={degreeItems}
            defaultValue={person?.degree ?? ""}
          />
          <TextField
            label="رشته تحصیلی"
            name="studyField"
            defaultValue={person?.studyField ?? ""}
          />
          <SelectField
            label="رسته"
            name="occupationalCategory"
            items={occupationalCategoryItems}
            defaultValue={person?.occupationalCategory ?? ""}
          />
          <TextField
            label="رشته شغلی اصلی"
            name="primaryJobFamily"
            defaultValue={person?.primaryJobFamily ?? ""}
          />
          <TextField
            label="رشته شغلی فعلی"
            name="currentJobFamily"
            defaultValue={person?.currentJobFamily ?? ""}
          />
          <TextField
            label="رشته شغلی آموزشی"
            name="teachingJobFamily"
            defaultValue={person?.teachingJobFamily ?? ""}
          />
          <TextField
            label="پست اصلی"
            name="primaryPostTitle"
            defaultValue={person?.primaryPostTitle ?? ""}
          />
          <TextField
            label="پست آموزشی"
            name="educationalPostTitle"
            defaultValue={person?.educationalPostTitle ?? ""}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="سمت، رشته تدریس و موظفی">
        <ResponsiveFormGrid>
          <SelectField
            label="سمت پایه"
            name="primaryPositionId"
            items={positionItems}
            defaultValue={person?.primaryPositionId ?? ""}
          />
          <SelectField
            label="رشته اصلی"
            name="primaryDisciplineId"
            items={disciplineItems}
            defaultValue={person?.primaryDisciplineId ?? ""}
          />
          <SelectField
            label="رشته فعلی"
            name="currentDisciplineId"
            items={disciplineItems}
            defaultValue={person?.currentDisciplineId ?? ""}
          />
          <TextField
            label="موظفی پیش‌فرض (ساعت)"
            name="defaultObligatedHours"
            type="number"
            min={0}
            max={60}
            step="0.5"
            dir="ltr"
            defaultValue={person?.defaultObligatedHours ?? ""}
            error={fieldErrors.defaultObligatedHours}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="سابقه خدمت">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="سال"
            name="serviceYears"
            type="number"
            min={0}
            max={60}
            dir="ltr"
            defaultValue={person?.serviceYears?.toString() ?? ""}
            error={fieldErrors.serviceYears}
            onClearError={clearError}
          />
          <TextField
            label="ماه"
            name="serviceMonths"
            type="number"
            min={0}
            max={11}
            dir="ltr"
            defaultValue={person?.serviceMonths?.toString() ?? ""}
            error={fieldErrors.serviceMonths}
            onClearError={clearError}
          />
          <TextField
            label="روز"
            name="serviceDays"
            type="number"
            min={0}
            max={31}
            dir="ltr"
            defaultValue={person?.serviceDays?.toString() ?? ""}
            error={fieldErrors.serviceDays}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="صلاحیت‌های تدریس و نقش‌ها">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className={labelClass}>نقش‌های دارای صلاحیت</p>
            <div className="flex flex-wrap gap-2">
              {ROLE_TYPES.map((role) => {
                const checked = selectedRoles.includes(role);
                return (
                  <label
                    key={role}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ring-1 transition-colors ${
                      checked
                        ? "bg-sky-50 font-medium text-sky-800 ring-sky-300"
                        : "bg-white/60 text-slate-600 ring-slate-200/80 hover:bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="qualifiedRoles"
                      value={role}
                      checked={checked}
                      onChange={() =>
                        setSelectedRoles((prev) =>
                          prev.includes(role)
                            ? prev.filter((item) => item !== role)
                            : [...prev, role]
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                    />
                    {ROLE_TYPE_LABELS[role] ?? role}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={labelClass}>
                رشته‌های تدریس دارای صلاحیت ({selectedDisciplines.length})
              </p>
              <div className="w-56">
                <Input
                  value={disciplineFilter}
                  onValueChange={setDisciplineFilter}
                  placeholder="فیلتر نام رشته…"
                  size="sm"
                />
              </div>
            </div>
            {selectedDisciplines.map((id) => (
              <input
                key={`hidden-${id}`}
                type="hidden"
                name="qualifiedDisciplineIds"
                value={id}
              />
            ))}
            <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-white/60 bg-white/40 p-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleDisciplines.length === 0 ? (
                <p className="col-span-full text-xs text-slate-500">
                  رشته‌ای مطابق جستجو پیدا نشد.
                </p>
              ) : (
                visibleDisciplines.map((disc) => {
                  const checked = selectedDisciplines.includes(disc.id);
                  return (
                    <label
                      key={disc.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                        checked
                          ? "bg-sky-50 font-medium text-sky-800"
                          : "text-slate-700 hover:bg-white/70"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDisciplines((prev) =>
                            prev.includes(disc.id)
                              ? prev.filter((item) => item !== disc.id)
                              : [...prev, disc.id]
                          )
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                      />
                      <span className="truncate">{disc.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="filled" size="lg" loading={pending}>
          {isEdit ? "ذخیره تغییرات" : "ثبت پرسنل"}
        </Button>
        <Link
          href={isEdit && person ? `/personnel/${person.id}` : "/personnel"}
          className="rounded-full px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          انصراف
        </Link>
      </div>
    </form>
  );
}
