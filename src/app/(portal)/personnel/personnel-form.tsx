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
import { QuickAddCatalogDialog } from "@/components/ui/quick-add-catalog-dialog";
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
import {
  buildSelectOptionsWithCurrent,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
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
  hireDate?: Date | null;
  retirementDate?: Date | null;
  mobile: string | null;
  phone: string | null;
  email?: string | null;
  postalCode?: string | null;
  address?: string | null;
  destinationOrgUnit?: string | null;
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
  job_family?: readonly { value: string; label: string }[];
  post_title?: readonly { value: string; label: string }[];
}

export interface PersonnelFormProps {
  mode: "create" | "edit";
  person?: PersonnelFormPerson;
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
  catalogOptions?: PersonnelCatalogOptions;
  canManageCatalogs?: boolean;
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

  const email = str("email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "نشانی ایمیل معتبر نیست.";
  }

  const rawPostal = str("postalCode");
  if (rawPostal && !/^\d{10}$/.test(normalizeDigits(rawPostal).replace(/\D/g, ""))) {
    errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
  }

  for (const [key, label] of [
    ["birthDate", "تاریخ تولد"],
    ["hireDate", "تاریخ استخدام"],
    ["retirementDate", "تاریخ بازنشستگی"],
  ] as const) {
    const val = str(key);
    if (val) {
      try {
        parseJalaliDate(val);
      } catch {
        errors[key] = `${label} شمسی معتبر نیست؛ نمونه درست: 1405/01/01`;
      }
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
  if (message.includes("تاریخ استخدام")) return { hireDate: message };
  if (message.includes("تاریخ بازنشستگی")) return { retirementDate: message };
  if (message.includes("ایمیل")) return { email: message };
  if (message.includes("کد پستی")) return { postalCode: message };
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
  value,
  onValueChange,
  searchable,
  onQuickAdd,
}: {
  label: string;
  name: string;
  items: readonly { value: string; label: string }[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  searchable?: boolean;
  onQuickAdd?: (initialLabel: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <Select
        name={name}
        items={items}
        defaultValue={defaultValue}
        value={value}
        onValueChange={onValueChange}
        searchable={searchable}
        onQuickAdd={onQuickAdd}
        size="lg"
      />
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
  canManageCatalogs = false,
}: PersonnelFormProps) {
  const isEdit = mode === "edit" && Boolean(person);
  const [disciplineFilter, setDisciplineFilter] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>(() => [
    ...(person?.qualifiedRoles ?? []),
  ]);
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>(
    () => (person?.qualifiedDisciplines ?? []).map((item) => item.id)
  );
  const [extraOptions, setExtraOptions] = useState<
    Partial<Record<CatalogCategoryKey, Array<{ value: string; label: string }>>>
  >({});
  const [selectedOverrides, setSelectedOverrides] = useState<
    Partial<Record<string, string>>
  >({});
  const [quickAddState, setQuickAddState] = useState<{
    category: CatalogCategoryKey;
    fieldName: string;
    initialLabel: string;
  } | null>(null);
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
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const data = new FormData(form);
    if (submitter?.name && submitter?.value) {
      data.set(submitter.name, submitter.value);
    }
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

  function mergeOptions(
    category: CatalogCategoryKey,
    base: readonly { value: string; label: string }[] | undefined,
    currentValue?: string | null,
    emptyLabel?: string
  ) {
    return buildSelectOptionsWithCurrent(
      [...(base ?? []), ...(extraOptions[category] ?? [])],
      currentValue,
      emptyLabel
    );
  }

  function quickAddHandler(category: CatalogCategoryKey, fieldName: string) {
    if (!canManageCatalogs) return undefined;
    return (initialLabel: string) =>
      setQuickAddState({ category, fieldName, initialLabel });
  }

  const staffCategoryItems = mergeOptions(
    "staff_category",
    catalogOptions?.staff_category?.length
      ? catalogOptions.staff_category
      : [
          { value: "school_staff", label: "کادر مدرسه" },
          { value: "admin_staff", label: "کادر اداری" },
          { value: "both", label: "هر دو" },
        ],
    person?.staffCategory ?? "school_staff"
  );
  const genderItems = mergeOptions(
    "person_gender",
    catalogOptions?.person_gender,
    person?.gender,
    "نامشخص"
  );
  const employmentStatusItems = mergeOptions(
    "employment_status",
    catalogOptions?.employment_status,
    person?.employmentStatus ?? "شاغل"
  );
  const employmentTypeItems = mergeOptions(
    "employment_type",
    catalogOptions?.employment_type,
    person?.employmentType,
    "نامشخص"
  );
  const currentStatusItems = mergeOptions(
    "current_status",
    catalogOptions?.current_status,
    person?.currentStatus,
    "نامشخص"
  );
  const employmentStateItems = mergeOptions(
    "employment_state",
    catalogOptions?.employment_state,
    person?.employmentState,
    "نامشخص"
  );
  const payrollStatusItems = mergeOptions(
    "payroll_status",
    catalogOptions?.payroll_status,
    person?.payrollStatus,
    "نامشخص"
  );
  const degreeItems = mergeOptions(
    "degree",
    catalogOptions?.degree,
    person?.degree,
    "نامشخص"
  );
  const occupationalCategoryItems = mergeOptions(
    "occupational_category",
    catalogOptions?.occupational_category,
    person?.occupationalCategory,
    "نامشخص"
  );
  const primaryJobFamilyItems = mergeOptions(
    "job_family",
    catalogOptions?.job_family,
    person?.primaryJobFamily,
    "نامشخص"
  );
  const currentJobFamilyItems = mergeOptions(
    "job_family",
    catalogOptions?.job_family,
    person?.currentJobFamily,
    "نامشخص"
  );
  const teachingJobFamilyItems = mergeOptions(
    "job_family",
    catalogOptions?.job_family,
    person?.teachingJobFamily,
    "نامشخص"
  );
  const primaryPostTitleItems = mergeOptions(
    "post_title",
    catalogOptions?.post_title,
    person?.primaryPostTitle,
    "نامشخص"
  );
  const educationalPostTitleItems = mergeOptions(
    "post_title",
    catalogOptions?.post_title,
    person?.educationalPostTitle,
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
    <>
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
          <TextField
            label="ایمیل"
            name="email"
            dir="ltr"
            type="email"
            placeholder="name@example.com"
            defaultValue={person?.email ?? ""}
            error={fieldErrors.email}
            onClearError={clearError}
          />
          <TextField
            label="کد پستی"
            name="postalCode"
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            placeholder="10 رقم"
            defaultValue={person?.postalCode ?? ""}
            error={fieldErrors.postalCode}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>نشانی</span>
          <textarea
            name="address"
            rows={2}
            defaultValue={person?.address ?? ""}
            className="rounded-xl border border-white/60 bg-white/55 px-3 py-2 text-sm text-slate-800 outline-none backdrop-blur transition-colors placeholder:text-slate-400 focus:border-sky-400"
          />
        </label>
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
            value={selectedOverrides.employmentStatus}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, employmentStatus: val }))
            }
            onQuickAdd={quickAddHandler("employment_status", "employmentStatus")}
            defaultValue={person?.employmentStatus ?? "شاغل"}
          />
          <SelectField
            label="نوع استخدام"
            name="employmentType"
            items={employmentTypeItems}
            value={selectedOverrides.employmentType}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, employmentType: val }))
            }
            onQuickAdd={quickAddHandler("employment_type", "employmentType")}
            defaultValue={person?.employmentType ?? ""}
          />
          <SelectField
            label="وضعیت جاری"
            name="currentStatus"
            items={currentStatusItems}
            value={selectedOverrides.currentStatus}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, currentStatus: val }))
            }
            onQuickAdd={quickAddHandler("current_status", "currentStatus")}
            defaultValue={person?.currentStatus ?? ""}
          />
          <SelectField
            label="حالت اشتغال"
            name="employmentState"
            items={employmentStateItems}
            value={selectedOverrides.employmentState}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, employmentState: val }))
            }
            onQuickAdd={quickAddHandler("employment_state", "employmentState")}
            defaultValue={person?.employmentState ?? ""}
          />
          <SelectField
            label="وضعیت حقوق‌بگیری"
            name="payrollStatus"
            items={payrollStatusItems}
            value={selectedOverrides.payrollStatus}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, payrollStatus: val }))
            }
            onQuickAdd={quickAddHandler("payroll_status", "payrollStatus")}
            defaultValue={person?.payrollStatus ?? ""}
          />
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="hireDate"
              name="hireDate"
              label="تاریخ استخدام (شمسی)"
              value={person?.hireDate ?? null}
            />
            <FieldError id="hireDate-error" message={fieldErrors.hireDate} />
          </div>
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="retirementDate"
              name="retirementDate"
              label="تاریخ بازنشستگی (شمسی)"
              value={person?.retirementDate ?? null}
            />
            <FieldError
              id="retirementDate-error"
              message={fieldErrors.retirementDate}
            />
          </div>
          <TextField
            label="واحد مقصد مأموریت / انتقال"
            name="destinationOrgUnit"
            defaultValue={person?.destinationOrgUnit ?? ""}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="تحصیلات و تخصص">
        <ResponsiveFormGrid columns={3}>
          <SelectField
            label="مدرک تحصیلی"
            name="degree"
            items={degreeItems}
            value={selectedOverrides.degree}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, degree: val }))
            }
            onQuickAdd={quickAddHandler("degree", "degree")}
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
            value={selectedOverrides.occupationalCategory}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, occupationalCategory: val }))
            }
            onQuickAdd={quickAddHandler(
              "occupational_category",
              "occupationalCategory"
            )}
            defaultValue={person?.occupationalCategory ?? ""}
          />
          <SelectField
            label="رشته شغلی اصلی"
            name="primaryJobFamily"
            items={primaryJobFamilyItems}
            value={selectedOverrides.primaryJobFamily}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, primaryJobFamily: val }))
            }
            onQuickAdd={quickAddHandler("job_family", "primaryJobFamily")}
            defaultValue={person?.primaryJobFamily ?? ""}
            searchable
          />
          <SelectField
            label="رشته شغلی فعلی"
            name="currentJobFamily"
            items={currentJobFamilyItems}
            value={selectedOverrides.currentJobFamily}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, currentJobFamily: val }))
            }
            onQuickAdd={quickAddHandler("job_family", "currentJobFamily")}
            defaultValue={person?.currentJobFamily ?? ""}
            searchable
          />
          <SelectField
            label="رشته شغلی آموزشی"
            name="teachingJobFamily"
            items={teachingJobFamilyItems}
            value={selectedOverrides.teachingJobFamily}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, teachingJobFamily: val }))
            }
            onQuickAdd={quickAddHandler("job_family", "teachingJobFamily")}
            defaultValue={person?.teachingJobFamily ?? ""}
            searchable
          />
          <SelectField
            label="پست اصلی"
            name="primaryPostTitle"
            items={primaryPostTitleItems}
            value={selectedOverrides.primaryPostTitle}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, primaryPostTitle: val }))
            }
            onQuickAdd={quickAddHandler("post_title", "primaryPostTitle")}
            defaultValue={person?.primaryPostTitle ?? ""}
            searchable
          />
          <SelectField
            label="پست آموزشی"
            name="educationalPostTitle"
            items={educationalPostTitleItems}
            value={selectedOverrides.educationalPostTitle}
            onValueChange={(val) =>
              setSelectedOverrides((p) => ({ ...p, educationalPostTitle: val }))
            }
            onQuickAdd={quickAddHandler("post_title", "educationalPostTitle")}
            defaultValue={person?.educationalPostTitle ?? ""}
            searchable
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
            searchable
          />
          <SelectField
            label="رشته اصلی"
            name="primaryDisciplineId"
            items={disciplineItems}
            defaultValue={person?.primaryDisciplineId ?? ""}
            searchable
          />
          <SelectField
            label="رشته فعلی"
            name="currentDisciplineId"
            items={disciplineItems}
            defaultValue={person?.currentDisciplineId ?? ""}
            searchable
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
        <Button
          type="submit"
          name="intent"
          value="save"
          variant="filled"
          size="lg"
          loading={pending}
        >
          {isEdit ? "ذخیره تغییرات" : "ثبت پرسنل"}
        </Button>
        {!isEdit ? (
          <Button
            type="submit"
            name="intent"
            value="save_and_new"
            variant="glass"
            size="lg"
            loading={pending}
          >
            ثبت و افزودن بعدی
          </Button>
        ) : null}
        <Link
          href={isEdit && person ? `/personnel/${person.id}` : "/personnel"}
          className="rounded-full px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          انصراف
        </Link>
      </div>
    </form>

    <QuickAddCatalogDialog
      category={quickAddState?.category ?? null}
      initialLabel={quickAddState?.initialLabel}
      onClose={() => setQuickAddState(null)}
      onCreated={(category, item) => {
        setExtraOptions((prev) => ({
          ...prev,
          [category]: [...(prev[category] ?? []), item],
        }));
        if (quickAddState) {
          setSelectedOverrides((prev) => ({
            ...prev,
            [quickAddState.fieldName]: item.value,
          }));
        }
      }}
    />
  </>
  );
}
