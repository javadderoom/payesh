"use client";

import { FieldError } from "@/components/ui/field-error";
import {
  FORM_LABEL_CLASS,
  FormSection,
  FormSelectField,
  FormTextField,
} from "@/components/ui/form-fields";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import type { CatalogCategoryKey } from "@/modules/catalogs/categories";
import type { PersonnelFormPerson } from "./personnel-form-shared";

type OptionItem = { value: string; label: string };

export interface PersonnelCoreSectionsProps {
  person?: PersonnelFormPerson;
  fieldErrors: Record<string, string>;
  clearError: (name: string) => void;
  selectedOverrides: Partial<Record<string, string>>;
  onOverrideChange: (fieldName: string, value: string) => void;
  quickAddHandler: (
    category: CatalogCategoryKey,
    fieldName: string
  ) => ((initialLabel: string) => void) | undefined;
  items: {
    staffCategory: OptionItem[];
    gender: OptionItem[];
    employmentStatus: OptionItem[];
    employmentType: OptionItem[];
    currentStatus: OptionItem[];
    employmentState: OptionItem[];
    payrollStatus: OptionItem[];
    degree: OptionItem[];
    occupationalCategory: OptionItem[];
    primaryJobFamily: OptionItem[];
    currentJobFamily: OptionItem[];
    teachingJobFamily: OptionItem[];
    primaryPostTitle: OptionItem[];
    educationalPostTitle: OptionItem[];
    position: OptionItem[];
    discipline: OptionItem[];
  };
}

export function PersonnelCoreSections({
  person,
  fieldErrors,
  clearError,
  selectedOverrides,
  onOverrideChange,
  quickAddHandler,
  items,
}: PersonnelCoreSectionsProps) {
  return (
    <>
      <FormSection title="هویت فردی">
        <ResponsiveFormGrid columns={3}>
          <FormTextField
            label="نام"
            name="firstName"
            defaultValue={person?.firstName ?? ""}
            error={fieldErrors.firstName}
            onClearError={clearError}
          />
          <FormTextField
            label="نام خانوادگی"
            name="lastName"
            defaultValue={person?.lastName ?? ""}
            error={fieldErrors.lastName}
            onClearError={clearError}
          />
          <FormTextField
            label="کد ملی"
            name="nationalCode"
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            defaultValue={person?.nationalCode ?? ""}
            error={fieldErrors.nationalCode}
            onClearError={clearError}
          />
          <FormTextField
            label="شماره پرسنلی"
            name="personnelCode"
            dir="ltr"
            inputMode="numeric"
            defaultValue={person?.personnelCode ?? ""}
            error={fieldErrors.personnelCode}
            onClearError={clearError}
          />
          <FormTextField
            label="نام پدر"
            name="fatherName"
            defaultValue={person?.fatherName ?? ""}
          />
          <FormSelectField
            label="جنسیت"
            name="gender"
            items={items.gender}
            defaultValue={person?.gender ?? ""}
          />
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="birthDate"
              name="birthDate"
              label="تاریخ تولد (شمسی)"
              value={person?.birthDate ?? null}
              aria-describedby={fieldErrors.birthDate ? "birthDate-error" : undefined}
              onChange={() => clearError("birthDate")}
            />
            <FieldError id="birthDate-error" message={fieldErrors.birthDate} />
          </div>
          <FormTextField
            label="شماره همراه"
            name="mobile"
            dir="ltr"
            inputMode="tel"
            placeholder="09121234567"
            defaultValue={person?.mobile ?? ""}
            error={fieldErrors.mobile}
            onClearError={clearError}
          />
          <FormTextField
            label="تلفن ثابت"
            name="phone"
            dir="ltr"
            inputMode="tel"
            defaultValue={person?.phone ?? ""}
          />
          <FormTextField
            label="ایمیل"
            name="email"
            dir="ltr"
            type="email"
            placeholder="name@example.com"
            defaultValue={person?.email ?? ""}
            error={fieldErrors.email}
            onClearError={clearError}
          />
          <FormTextField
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
          <span className={FORM_LABEL_CLASS}>نشانی</span>
          <textarea
            name="address"
            rows={2}
            defaultValue={person?.address ?? ""}
            className="rounded-xl border border-white/60 bg-white/55 px-3 py-2 text-sm text-slate-800 outline-none backdrop-blur transition-colors placeholder:text-slate-400 focus:border-sky-400"
          />
        </label>
      </FormSection>

      <FormSection title="وضعیت استخدامی">
        <ResponsiveFormGrid columns={3}>
          <FormSelectField
            label="نوع کادر"
            name="staffCategory"
            items={items.staffCategory}
            defaultValue={person?.staffCategory ?? "school_staff"}
          />
          <FormSelectField
            label="وضعیت اشتغال"
            name="employmentStatus"
            items={items.employmentStatus}
            value={selectedOverrides.employmentStatus}
            onValueChange={(val) => onOverrideChange("employmentStatus", val)}
            onQuickAdd={quickAddHandler("employment_status", "employmentStatus")}
            defaultValue={person?.employmentStatus ?? "شاغل"}
          />
          <FormSelectField
            label="نوع استخدام"
            name="employmentType"
            items={items.employmentType}
            value={selectedOverrides.employmentType}
            onValueChange={(val) => onOverrideChange("employmentType", val)}
            onQuickAdd={quickAddHandler("employment_type", "employmentType")}
            defaultValue={person?.employmentType ?? ""}
          />
          <FormSelectField
            label="وضعیت جاری"
            name="currentStatus"
            items={items.currentStatus}
            value={selectedOverrides.currentStatus}
            onValueChange={(val) => onOverrideChange("currentStatus", val)}
            onQuickAdd={quickAddHandler("current_status", "currentStatus")}
            defaultValue={person?.currentStatus ?? ""}
          />
          <FormSelectField
            label="حالت اشتغال"
            name="employmentState"
            items={items.employmentState}
            value={selectedOverrides.employmentState}
            onValueChange={(val) => onOverrideChange("employmentState", val)}
            onQuickAdd={quickAddHandler("employment_state", "employmentState")}
            defaultValue={person?.employmentState ?? ""}
          />
          <FormSelectField
            label="وضعیت حقوق‌بگیری"
            name="payrollStatus"
            items={items.payrollStatus}
            value={selectedOverrides.payrollStatus}
            onValueChange={(val) => onOverrideChange("payrollStatus", val)}
            onQuickAdd={quickAddHandler("payroll_status", "payrollStatus")}
            defaultValue={person?.payrollStatus ?? ""}
          />
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="hireDate"
              name="hireDate"
              label="تاریخ استخدام (شمسی)"
              value={person?.hireDate ?? null}
              aria-describedby={fieldErrors.hireDate ? "hireDate-error" : undefined}
              onChange={() => clearError("hireDate")}
            />
            <FieldError id="hireDate-error" message={fieldErrors.hireDate} />
          </div>
          <div className="flex flex-col gap-1">
            <JalaliDateInput
              id="retirementDate"
              name="retirementDate"
              label="تاریخ بازنشستگی (شمسی)"
              value={person?.retirementDate ?? null}
              aria-describedby={
                fieldErrors.retirementDate ? "retirementDate-error" : undefined
              }
              onChange={() => clearError("retirementDate")}
            />
            <FieldError
              id="retirementDate-error"
              message={fieldErrors.retirementDate}
            />
          </div>
          <FormTextField
            label="واحد مقصد مأموریت / انتقال"
            name="destinationOrgUnit"
            defaultValue={person?.destinationOrgUnit ?? ""}
          />
        </ResponsiveFormGrid>
      </FormSection>

      <FormSection title="تحصیلات و تخصص">
        <ResponsiveFormGrid columns={3}>
          <FormSelectField
            label="مدرک تحصیلی"
            name="degree"
            items={items.degree}
            value={selectedOverrides.degree}
            onValueChange={(val) => onOverrideChange("degree", val)}
            onQuickAdd={quickAddHandler("degree", "degree")}
            defaultValue={person?.degree ?? ""}
          />
          <FormTextField
            label="رشته تحصیلی"
            name="studyField"
            defaultValue={person?.studyField ?? ""}
          />
          <FormSelectField
            label="رسته"
            name="occupationalCategory"
            items={items.occupationalCategory}
            value={selectedOverrides.occupationalCategory}
            onValueChange={(val) =>
              onOverrideChange("occupationalCategory", val)
            }
            onQuickAdd={quickAddHandler(
              "occupational_category",
              "occupationalCategory"
            )}
            defaultValue={person?.occupationalCategory ?? ""}
          />
          <FormSelectField
            label="رشته شغلی اصلی"
            name="primaryJobFamily"
            items={items.primaryJobFamily}
            value={selectedOverrides.primaryJobFamily}
            onValueChange={(val) => onOverrideChange("primaryJobFamily", val)}
            onQuickAdd={quickAddHandler("job_family", "primaryJobFamily")}
            defaultValue={person?.primaryJobFamily ?? ""}
            searchable
          />
          <FormSelectField
            label="رشته شغلی فعلی"
            name="currentJobFamily"
            items={items.currentJobFamily}
            value={selectedOverrides.currentJobFamily}
            onValueChange={(val) => onOverrideChange("currentJobFamily", val)}
            onQuickAdd={quickAddHandler("job_family", "currentJobFamily")}
            defaultValue={person?.currentJobFamily ?? ""}
            searchable
          />
          <FormSelectField
            label="رشته شغلی آموزشی"
            name="teachingJobFamily"
            items={items.teachingJobFamily}
            value={selectedOverrides.teachingJobFamily}
            onValueChange={(val) => onOverrideChange("teachingJobFamily", val)}
            onQuickAdd={quickAddHandler("job_family", "teachingJobFamily")}
            defaultValue={person?.teachingJobFamily ?? ""}
            searchable
          />
          <FormSelectField
            label="پست اصلی"
            name="primaryPostTitle"
            items={items.primaryPostTitle}
            value={selectedOverrides.primaryPostTitle}
            onValueChange={(val) => onOverrideChange("primaryPostTitle", val)}
            onQuickAdd={quickAddHandler("post_title", "primaryPostTitle")}
            defaultValue={person?.primaryPostTitle ?? ""}
            searchable
          />
          <FormSelectField
            label="پست آموزشی"
            name="educationalPostTitle"
            items={items.educationalPostTitle}
            value={selectedOverrides.educationalPostTitle}
            onValueChange={(val) =>
              onOverrideChange("educationalPostTitle", val)
            }
            onQuickAdd={quickAddHandler("post_title", "educationalPostTitle")}
            defaultValue={person?.educationalPostTitle ?? ""}
            searchable
          />
        </ResponsiveFormGrid>
      </FormSection>

      <FormSection title="سمت، رشته تدریس و موظفی">
        <ResponsiveFormGrid>
          <FormSelectField
            label="سمت پایه"
            name="primaryPositionId"
            items={items.position}
            defaultValue={person?.primaryPositionId ?? ""}
            searchable
          />
          <FormSelectField
            label="رشته اصلی"
            name="primaryDisciplineId"
            items={items.discipline}
            defaultValue={person?.primaryDisciplineId ?? ""}
            searchable
          />
          <FormSelectField
            label="رشته فعلی"
            name="currentDisciplineId"
            items={items.discipline}
            defaultValue={person?.currentDisciplineId ?? ""}
            searchable
          />
          <FormTextField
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
      </FormSection>

      <FormSection title="سابقه خدمت">
        <ResponsiveFormGrid columns={3}>
          <FormTextField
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
          <FormTextField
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
          <FormTextField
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
      </FormSection>
    </>
  );
}
