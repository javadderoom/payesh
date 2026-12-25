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
import { QuickAddCatalogDialog } from "@/components/ui/quick-add-catalog-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { normalizeDigits } from "@/core/normalization";
import {
  buildSelectOptionsWithCurrent,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import {
  createOrgUnitAction,
  updateOrgUnitAction,
  type OrgUnitFormState,
} from "./actions";

export interface OrgUnitFormData {
  id: string;
  unitCode: string;
  parentUnitCode: string | null;
  parentSchoolId?: string | null;
  name: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  province: string | null;
  district: string | null;
  educationLevel: string | null;
  modality: string | null;
  subModality?: string | null;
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
  isPoolUnit?: boolean | null;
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
  classroomCount?: number;
  computerRoomCount?: number;
  isShahed?: boolean;
  isQuranic?: boolean;
}

export interface OrgUnitCatalogOptions {
  unit_type?: readonly { value: string; label: string }[];
  unit_subtype?: readonly { value: string; label: string }[];
  education_level?: readonly { value: string; label: string }[];
  modality?: readonly { value: string; label: string }[];
  sub_modality?: readonly { value: string; label: string }[];
  governance_type?: readonly { value: string; label: string }[];
  gender_type?: readonly { value: string; label: string }[];
  shift_type?: readonly { value: string; label: string }[];
  sub_shift_type?: readonly { value: string; label: string }[];
  location_type?: readonly { value: string; label: string }[];
  annex_status?: readonly { value: string; label: string }[];
  complex_type?: readonly { value: string; label: string }[];
  activity_status?: readonly { value: string; label: string }[];
}

export interface OrgUnitFormProps {
  mode: "create" | "edit";
  unit?: OrgUnitFormData;
  catalogOptions?: OrgUnitCatalogOptions;
  parentSchoolOptions?: readonly { id: string; name: string; unitCode: string }[];
  canManageCatalogs?: boolean;
}

const ACTIVE_ITEMS = [
  { value: "true", label: "فعال" },
  { value: "false", label: "غیرفعال" },
];

const POOL_UNIT_ITEMS = [
  { value: "auto", label: "تشخیص خودکار (بر اساس نیاز و ابلاغ)" },
  { value: "true", label: "استخر نیرو (دستی)" },
  { value: "false", label: "واحد عادی (غیراستخر دستی)" },
];

const COUNT_FIELDS: ReadonlyArray<readonly [string, string, number]> = [
  ["studentCount", "دانش‌آموز واحد", 100000],
  ["studentCountTotal", "دانش‌آموز کل", 100000],
  ["dormStudentCount", "دانش‌آموز خوابگاهی", 100000],
  ["inclusiveStudentCount", "دانش‌آموز تلفیقی", 100000],
  ["classroomCount", "تعداد کلاس", 10000],
  ["computerRoomCount", "تعداد اتاق رایانه", 1000],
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
export function OrgUnitForm({
  mode,
  unit,
  catalogOptions,
  parentSchoolOptions = [],
  canManageCatalogs = false,
}: OrgUnitFormProps) {
  const action = mode === "edit" ? updateOrgUnitAction : createOrgUnitAction;
  const [state, formAction, pending] = useActionState<OrgUnitFormState, FormData>(
    action,
    { ok: false }
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const data = new FormData(form);
    if (submitter?.name && submitter?.value) {
      data.set(submitter.name, submitter.value);
    }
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

  const cancelHref =
    mode === "edit" && unit ? `/org-units/${unit.id}` : "/org-units";

  const unitTypeItems = mergeOptions(
    "unit_type",
    catalogOptions?.unit_type?.length
      ? catalogOptions.unit_type
      : [
          { value: "school", label: "مدرسه" },
          { value: "admin_unit", label: "واحد اداری" },
        ],
    unit?.unitType ?? "school"
  );
  const unitSubtypeItems = mergeOptions(
    "unit_subtype",
    catalogOptions?.unit_subtype,
    unit?.unitSubtype,
    "نامشخص"
  );
  const educationLevelItems = mergeOptions(
    "education_level",
    catalogOptions?.education_level,
    unit?.educationLevel,
    "نامشخص"
  );
  const modalityItems = mergeOptions(
    "modality",
    catalogOptions?.modality,
    unit?.modality,
    "نامشخص"
  );
  const subModalityItems = mergeOptions(
    "sub_modality",
    catalogOptions?.sub_modality,
    unit?.subModality,
    "نامشخص"
  );
  const governanceItems = mergeOptions(
    "governance_type",
    catalogOptions?.governance_type,
    unit?.governanceType,
    "نامشخص"
  );
  const genderItems = mergeOptions(
    "gender_type",
    catalogOptions?.gender_type,
    unit?.genderType,
    "نامشخص"
  );
  const shiftItems = mergeOptions(
    "shift_type",
    catalogOptions?.shift_type,
    unit?.shiftType,
    "نامشخص"
  );
  const subShiftItems = mergeOptions(
    "sub_shift_type",
    catalogOptions?.sub_shift_type,
    unit?.subShiftType,
    "نامشخص"
  );
  const locationItems = mergeOptions(
    "location_type",
    catalogOptions?.location_type,
    unit?.locationType,
    "نامشخص"
  );
  const annexItems = mergeOptions(
    "annex_status",
    catalogOptions?.annex_status,
    unit?.annexStatus,
    "نامشخص"
  );
  const complexItems = mergeOptions(
    "complex_type",
    catalogOptions?.complex_type,
    unit?.complexType,
    "نامشخص"
  );
  const activityStatusItems = mergeOptions(
    "activity_status",
    catalogOptions?.activity_status,
    unit?.activityStatus ?? (unit?.isActive === false ? "غیرفعال" : "فعال"),
    "نامشخص"
  );
  const parentSchoolItems = [
    { value: "", label: "بدون مدرسه مادر (مستقل)" },
    ...parentSchoolOptions
      .filter((option) => option.id !== unit?.id)
      .map((option) => ({
        value: option.id,
        label: option.unitCode ? `${option.name} (${option.unitCode})` : option.name,
      })),
  ];

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {mode === "edit" && unit ? (
          <input type="hidden" name="id" value={unit.id} />
        ) : null}
        <input type="hidden" name="isShahedMarker" value="1" />
        <input type="hidden" name="isQuranicMarker" value="1" />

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
                items={unitTypeItems}
                defaultValue={unit?.unitType ?? "school"}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>نوع فرعی</span>
              <Select
                name="unitSubtype"
                items={unitSubtypeItems}
                value={selectedOverrides.unitSubtype}
                defaultValue={unit?.unitSubtype ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, unitSubtype: val }))
                }
                onQuickAdd={quickAddHandler("unit_subtype", "unitSubtype")}
                size="lg"
              />
            </label>
            <TextField
              label="کد منطقه / واحد مادر"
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
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>شرح وضعیت فعالیت</span>
              <Select
                name="activityStatus"
                items={activityStatusItems}
                value={selectedOverrides.activityStatus}
                defaultValue={
                  unit?.activityStatus ??
                  (unit?.isActive === false ? "غیرفعال" : "فعال")
                }
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, activityStatus: val }))
                }
                onQuickAdd={quickAddHandler("activity_status", "activityStatus")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>نقش استخر نیرو</span>
              <Select
                name="isPoolUnit"
                items={POOL_UNIT_ITEMS}
                defaultValue={
                  unit?.isPoolUnit === true
                    ? "true"
                    : unit?.isPoolUnit === false
                      ? "false"
                      : "auto"
                }
                size="lg"
              />
            </label>
            {parentSchoolItems.length > 1 ? (
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={labelClass}>مدرسه مادر (برای واحدهای ضمیمه)</span>
                <Select
                  name="parentSchoolId"
                  items={parentSchoolItems}
                  defaultValue={unit?.parentSchoolId ?? ""}
                  searchable
                  searchPlaceholder="جستجوی نام یا کد مدرسه مادر…"
                  size="lg"
                />
              </label>
            ) : null}
          </ResponsiveFormGrid>
        </Section>

        <Section title="مشخصات آموزشی و سازمانی">
          <ResponsiveFormGrid columns={3}>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>دوره تحصیلی</span>
              <Select
                name="educationLevel"
                items={educationLevelItems}
                value={selectedOverrides.educationLevel}
                defaultValue={unit?.educationLevel ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, educationLevel: val }))
                }
                onQuickAdd={quickAddHandler("education_level", "educationLevel")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>شیوه / حالت</span>
              <Select
                name="modality"
                items={modalityItems}
                value={selectedOverrides.modality}
                defaultValue={unit?.modality ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, modality: val }))
                }
                onQuickAdd={quickAddHandler("modality", "modality")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>زیرشیوه</span>
              <Select
                name="subModality"
                items={subModalityItems}
                value={selectedOverrides.subModality}
                defaultValue={unit?.subModality ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, subModality: val }))
                }
                onQuickAdd={quickAddHandler("sub_modality", "subModality")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>نوع اداره</span>
              <Select
                name="governanceType"
                items={governanceItems}
                value={selectedOverrides.governanceType}
                defaultValue={unit?.governanceType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, governanceType: val }))
                }
                onQuickAdd={quickAddHandler("governance_type", "governanceType")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>جنسیت</span>
              <Select
                name="genderType"
                items={genderItems}
                value={selectedOverrides.genderType}
                defaultValue={unit?.genderType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, genderType: val }))
                }
                onQuickAdd={quickAddHandler("gender_type", "genderType")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>نوبت</span>
              <Select
                name="shiftType"
                items={shiftItems}
                value={selectedOverrides.shiftType}
                defaultValue={unit?.shiftType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, shiftType: val }))
                }
                onQuickAdd={quickAddHandler("shift_type", "shiftType")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>زیرنوبت</span>
              <Select
                name="subShiftType"
                items={subShiftItems}
                value={selectedOverrides.subShiftType}
                defaultValue={unit?.subShiftType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, subShiftType: val }))
                }
                onQuickAdd={quickAddHandler("sub_shift_type", "subShiftType")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>محل استقرار</span>
              <Select
                name="locationType"
                items={locationItems}
                value={selectedOverrides.locationType}
                defaultValue={unit?.locationType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, locationType: val }))
                }
                onQuickAdd={quickAddHandler("location_type", "locationType")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>وضعیت ضمیمه</span>
              <Select
                name="annexStatus"
                items={annexItems}
                value={selectedOverrides.annexStatus}
                defaultValue={unit?.annexStatus ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, annexStatus: val }))
                }
                onQuickAdd={quickAddHandler("annex_status", "annexStatus")}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>نوع مجتمع</span>
              <Select
                name="complexType"
                items={complexItems}
                value={selectedOverrides.complexType}
                defaultValue={unit?.complexType ?? ""}
                onValueChange={(val) =>
                  setSelectedOverrides((p) => ({ ...p, complexType: val }))
                }
                onQuickAdd={quickAddHandler("complex_type", "complexType")}
                size="lg"
              />
            </label>
            <NumberField
              label="درجه مدرسه"
              name="schoolGrade"
              defaultValue={unit?.schoolGrade}
              max={10}
              error={fieldErrors.schoolGrade}
              onClearError={clearError}
            />
          </ResponsiveFormGrid>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                name="isShahed"
                defaultChecked={unit?.isShahed ?? false}
                className="h-4 w-4 rounded border-slate-300 text-sky-700"
              />
              مدرسه شاهد
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                name="isQuranic"
                defaultChecked={unit?.isQuranic ?? false}
                className="h-4 w-4 rounded border-slate-300 text-sky-700"
              />
              مدرسه قرآنی
            </label>
          </div>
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
              label="تعداد کلاس"
              name="classroomCount"
              defaultValue={unit?.classroomCount}
              max={10000}
              error={fieldErrors.classroomCount}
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
              label="اتاق رایانه"
              name="computerRoomCount"
              defaultValue={unit?.computerRoomCount}
              max={1000}
              error={fieldErrors.computerRoomCount}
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
          <Button
            type="submit"
            name="intent"
            value="save"
            variant="filled"
            size="lg"
            loading={pending}
          >
            {mode === "edit" ? "ذخیره تغییرات" : "ثبت واحد"}
          </Button>
          {mode === "create" ? (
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
            href={cancelHref}
            className="inline-flex min-h-10 items-center rounded-xl px-4 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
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
