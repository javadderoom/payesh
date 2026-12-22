"use client";

import { useActionState, useEffect, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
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

const labelClass = "text-[13px] font-medium text-slate-700";

function TextField({
  label,
  name,
  ...props
}: ComponentProps<typeof Input> & { label: string; name: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <Input name={name} size="lg" {...props} />
    </label>
  );
}

function NumberField({
  label,
  name,
  defaultValue,
  max = 100000,
}: {
  label: string;
  name: string;
  defaultValue?: number | null;
  max?: number;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <Input
        name={name}
        type="number"
        min={0}
        max={max}
        step={1}
        dir="ltr"
        defaultValue={
          defaultValue !== null && defaultValue !== undefined
            ? String(defaultValue)
            : ""
        }
        size="lg"
      />
    </label>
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

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  const cancelHref =
    mode === "edit" && unit ? `/org-units/${unit.id}` : "/org-units";

  return (
    <form action={formAction} className="space-y-4">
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
          />
          <TextField
            label="نام واحد"
            name="name"
            required
            defaultValue={unit?.name ?? ""}
            placeholder="نام کامل مدرسه یا واحد"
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
          />
          <TextField
            label="کد واحد مادر"
            name="parentUnitCode"
            dir="ltr"
            defaultValue={unit?.parentUnitCode ?? ""}
            placeholder="مثلاً 1286"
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
          />
          <NumberField
            label="دانش‌آموز کل (با ضمائم)"
            name="studentCountTotal"
            defaultValue={unit?.studentCountTotal}
          />
          <NumberField
            label="دانش‌آموز خوابگاهی"
            name="dormStudentCount"
            defaultValue={unit?.dormStudentCount}
          />
          <NumberField
            label="دانش‌آموز تلفیقی"
            name="inclusiveStudentCount"
            defaultValue={unit?.inclusiveStudentCount}
          />
          <NumberField
            label="آزمایشگاه"
            name="labCount"
            defaultValue={unit?.labCount}
          />
          <NumberField
            label="کارگاه"
            name="workshopCount"
            defaultValue={unit?.workshopCount}
          />
          <NumberField
            label="کامپیوتر سایت"
            name="siteComputerCount"
            defaultValue={unit?.siteComputerCount}
          />
          <NumberField
            label="آشپزخانه"
            name="kitchenCount"
            defaultValue={unit?.kitchenCount}
          />
          <NumberField
            label="سلف سرویس"
            name="diningHallCount"
            defaultValue={unit?.diningHallCount}
          />
          <NumberField
            label="اتاق سرایداری"
            name="janitorRoomCount"
            defaultValue={unit?.janitorRoomCount}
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
