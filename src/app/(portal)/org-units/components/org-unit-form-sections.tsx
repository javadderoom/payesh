"use client";

import {
  FORM_LABEL_CLASS,
  FormNumberField,
  FormSection,
  FormSelectField,
  FormTextField,
} from "@/components/ui/form-fields";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import type { CatalogCategoryKey } from "@/modules/catalogs/categories";
import {
  ACTIVE_ITEMS,
  POOL_UNIT_ITEMS,
  type OrgUnitFormData,
} from "./org-unit-form-shared";

type OptionItem = { value: string; label: string };

export interface OrgUnitFormSectionsProps {
  unit?: OrgUnitFormData;
  fieldErrors: Record<string, string>;
  clearError: (name: string) => void;
  selectedOverrides: Partial<Record<string, string>>;
  onOverrideChange: (fieldName: string, value: string) => void;
  quickAddHandler: (
    category: CatalogCategoryKey,
    fieldName: string
  ) => ((initialLabel: string) => void) | undefined;
  items: {
    unitType: OptionItem[];
    unitSubtype: OptionItem[];
    educationLevel: OptionItem[];
    modality: OptionItem[];
    subModality: OptionItem[];
    governance: OptionItem[];
    gender: OptionItem[];
    shift: OptionItem[];
    subShift: OptionItem[];
    location: OptionItem[];
    annex: OptionItem[];
    complex: OptionItem[];
    activityStatus: OptionItem[];
    parentSchool: OptionItem[];
  };
}

export function OrgUnitFormSections({
  unit,
  fieldErrors,
  clearError,
  selectedOverrides,
  onOverrideChange,
  quickAddHandler,
  items,
}: OrgUnitFormSectionsProps) {
  return (
    <>
      <FormSection title="هویت و نوع واحد">
        <ResponsiveFormGrid columns={3}>
          <FormTextField
            label="کد واحد"
            name="unitCode"
            dir="ltr"
            defaultValue={unit?.unitCode ?? ""}
            placeholder="مثلاً 28000503"
            error={fieldErrors.unitCode}
            onClearError={clearError}
          />
          <FormTextField
            label="نام واحد"
            name="name"
            defaultValue={unit?.name ?? ""}
            placeholder="نام کامل مدرسه یا واحد"
            error={fieldErrors.name}
            onClearError={clearError}
          />
          <FormSelectField
            label="نوع واحد"
            name="unitType"
            items={items.unitType}
            defaultValue={unit?.unitType ?? "school"}
          />
          <FormSelectField
            label="نوع فرعی"
            name="unitSubtype"
            items={items.unitSubtype}
            value={selectedOverrides.unitSubtype}
            defaultValue={unit?.unitSubtype ?? ""}
            onValueChange={(val) => onOverrideChange("unitSubtype", val)}
            onQuickAdd={quickAddHandler("unit_subtype", "unitSubtype")}
          />
          <FormTextField
            label="کد منطقه / واحد مادر"
            name="parentUnitCode"
            dir="ltr"
            defaultValue={unit?.parentUnitCode ?? ""}
            placeholder="مثلاً 1286"
            error={fieldErrors.parentUnitCode}
            onClearError={clearError}
          />
          <FormSelectField
            label="وضعیت فعالیت"
            name="isActive"
            items={ACTIVE_ITEMS}
            defaultValue={unit?.isActive === false ? "false" : "true"}
          />
          <FormSelectField
            label="شرح وضعیت فعالیت"
            name="activityStatus"
            items={items.activityStatus}
            value={selectedOverrides.activityStatus}
            defaultValue={
              unit?.activityStatus ??
              (unit?.isActive === false ? "غیرفعال" : "فعال")
            }
            onValueChange={(val) => onOverrideChange("activityStatus", val)}
            onQuickAdd={quickAddHandler("activity_status", "activityStatus")}
          />
          <FormSelectField
            label="نقش استخر نیرو"
            name="isPoolUnit"
            items={POOL_UNIT_ITEMS}
            defaultValue={
              unit?.isPoolUnit === true
                ? "true"
                : unit?.isPoolUnit === false
                  ? "false"
                  : "auto"
            }
          />
          {items.parentSchool.length > 1 ? (
            <FormSelectField
              label="مدرسه مادر (برای واحدهای ضمیمه)"
              name="parentSchoolId"
              items={items.parentSchool}
              defaultValue={unit?.parentSchoolId ?? ""}
              searchable
              className="sm:col-span-2"
            />
          ) : null}
        </ResponsiveFormGrid>
      </FormSection>

      <FormSection title="مشخصات آموزشی و سازمانی">
        <ResponsiveFormGrid columns={3}>
          <FormSelectField
            label="دوره تحصیلی"
            name="educationLevel"
            items={items.educationLevel}
            value={selectedOverrides.educationLevel}
            defaultValue={unit?.educationLevel ?? ""}
            onValueChange={(val) => onOverrideChange("educationLevel", val)}
            onQuickAdd={quickAddHandler("education_level", "educationLevel")}
          />
          <FormSelectField
            label="شیوه / حالت"
            name="modality"
            items={items.modality}
            value={selectedOverrides.modality}
            defaultValue={unit?.modality ?? ""}
            onValueChange={(val) => onOverrideChange("modality", val)}
            onQuickAdd={quickAddHandler("modality", "modality")}
          />
          <FormSelectField
            label="زیرشیوه"
            name="subModality"
            items={items.subModality}
            value={selectedOverrides.subModality}
            defaultValue={unit?.subModality ?? ""}
            onValueChange={(val) => onOverrideChange("subModality", val)}
            onQuickAdd={quickAddHandler("sub_modality", "subModality")}
          />
          <FormSelectField
            label="نوع اداره"
            name="governanceType"
            items={items.governance}
            value={selectedOverrides.governanceType}
            defaultValue={unit?.governanceType ?? ""}
            onValueChange={(val) => onOverrideChange("governanceType", val)}
            onQuickAdd={quickAddHandler("governance_type", "governanceType")}
          />
          <FormSelectField
            label="جنسیت"
            name="genderType"
            items={items.gender}
            value={selectedOverrides.genderType}
            defaultValue={unit?.genderType ?? ""}
            onValueChange={(val) => onOverrideChange("genderType", val)}
            onQuickAdd={quickAddHandler("gender_type", "genderType")}
          />
          <FormSelectField
            label="نوبت"
            name="shiftType"
            items={items.shift}
            value={selectedOverrides.shiftType}
            defaultValue={unit?.shiftType ?? ""}
            onValueChange={(val) => onOverrideChange("shiftType", val)}
            onQuickAdd={quickAddHandler("shift_type", "shiftType")}
          />
          <FormSelectField
            label="زیرنوبت"
            name="subShiftType"
            items={items.subShift}
            value={selectedOverrides.subShiftType}
            defaultValue={unit?.subShiftType ?? ""}
            onValueChange={(val) => onOverrideChange("subShiftType", val)}
            onQuickAdd={quickAddHandler("sub_shift_type", "subShiftType")}
          />
          <FormSelectField
            label="محل استقرار"
            name="locationType"
            items={items.location}
            value={selectedOverrides.locationType}
            defaultValue={unit?.locationType ?? ""}
            onValueChange={(val) => onOverrideChange("locationType", val)}
            onQuickAdd={quickAddHandler("location_type", "locationType")}
          />
          <FormSelectField
            label="وضعیت ضمیمه"
            name="annexStatus"
            items={items.annex}
            value={selectedOverrides.annexStatus}
            defaultValue={unit?.annexStatus ?? ""}
            onValueChange={(val) => onOverrideChange("annexStatus", val)}
            onQuickAdd={quickAddHandler("annex_status", "annexStatus")}
          />
          <FormSelectField
            label="نوع مجتمع"
            name="complexType"
            items={items.complex}
            value={selectedOverrides.complexType}
            defaultValue={unit?.complexType ?? ""}
            onValueChange={(val) => onOverrideChange("complexType", val)}
            onQuickAdd={quickAddHandler("complex_type", "complexType")}
          />
          <FormNumberField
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
      </FormSection>

      <FormSection title="تماس و نشانی">
        <ResponsiveFormGrid>
          <FormTextField
            label="استان"
            name="province"
            defaultValue={unit?.province ?? ""}
          />
          <FormTextField
            label="منطقه"
            name="district"
            defaultValue={unit?.district ?? ""}
          />
          <FormTextField
            label="تلفن"
            name="phone"
            dir="ltr"
            defaultValue={unit?.phone ?? ""}
            placeholder="01144662211"
          />
          <FormTextField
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
          <span className={FORM_LABEL_CLASS}>نشانی</span>
          <textarea
            name="address"
            rows={2}
            defaultValue={unit?.address ?? ""}
            className="rounded-xl border border-white/60 bg-white/55 px-3 py-2 text-sm text-slate-800 outline-none backdrop-blur transition-colors placeholder:text-slate-400 focus:border-sky-400"
          />
        </label>
      </FormSection>

      <FormSection title="آمار دانش‌آموزان و فضاها">
        <ResponsiveFormGrid columns={3}>
          <FormNumberField
            label="دانش‌آموز واحد"
            name="studentCount"
            defaultValue={unit?.studentCount}
            error={fieldErrors.studentCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="دانش‌آموز کل (با ضمائم)"
            name="studentCountTotal"
            defaultValue={unit?.studentCountTotal}
            error={fieldErrors.studentCountTotal}
            onClearError={clearError}
          />
          <FormNumberField
            label="تعداد کلاس"
            name="classroomCount"
            defaultValue={unit?.classroomCount}
            max={10000}
            error={fieldErrors.classroomCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="دانش‌آموز خوابگاهی"
            name="dormStudentCount"
            defaultValue={unit?.dormStudentCount}
            error={fieldErrors.dormStudentCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="دانش‌آموز تلفیقی"
            name="inclusiveStudentCount"
            defaultValue={unit?.inclusiveStudentCount}
            error={fieldErrors.inclusiveStudentCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="آزمایشگاه"
            name="labCount"
            defaultValue={unit?.labCount}
            error={fieldErrors.labCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="اتاق رایانه"
            name="computerRoomCount"
            defaultValue={unit?.computerRoomCount}
            max={1000}
            error={fieldErrors.computerRoomCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="کارگاه"
            name="workshopCount"
            defaultValue={unit?.workshopCount}
            error={fieldErrors.workshopCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="کامپیوتر سایت"
            name="siteComputerCount"
            defaultValue={unit?.siteComputerCount}
            error={fieldErrors.siteComputerCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="آشپزخانه"
            name="kitchenCount"
            defaultValue={unit?.kitchenCount}
            error={fieldErrors.kitchenCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="سلف سرویس"
            name="diningHallCount"
            defaultValue={unit?.diningHallCount}
            error={fieldErrors.diningHallCount}
            onClearError={clearError}
          />
          <FormNumberField
            label="اتاق سرایداری"
            name="janitorRoomCount"
            defaultValue={unit?.janitorRoomCount}
            error={fieldErrors.janitorRoomCount}
            onClearError={clearError}
          />
        </ResponsiveFormGrid>
      </FormSection>
    </>
  );
}
