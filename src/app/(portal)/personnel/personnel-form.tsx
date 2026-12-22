"use client";

import {
  useActionState,
  useEffect,
  useId,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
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
}

export interface PersonnelFormProps {
  mode: "create" | "edit";
  person?: PersonnelFormPerson;
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
}

const STAFF_CATEGORY_ITEMS = [
  { value: "school_staff", label: "کادر مدرسه" },
  { value: "admin_staff", label: "کادر اداری" },
  { value: "both", label: "هر دو" },
];

const GENDER_ITEMS = [
  { value: "", label: "نامشخص" },
  { value: "مرد", label: "مرد" },
  { value: "زن", label: "زن" },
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

function SelectField({
  label,
  items,
  defaultValue,
  ...props
}: ComponentProps<typeof Select> & {
  label: string;
  items: readonly { value: string; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <Select
        items={items}
        defaultValue={defaultValue ?? items[0]?.value ?? ""}
        size="lg"
        aria-label={label}
        {...props}
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="glass-panel space-y-3 rounded-2xl p-4"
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
}: PersonnelFormProps) {
  const isEdit = mode === "edit" && Boolean(person);
  const [state, formAction, pending] = useActionState<
    PersonnelFormState,
    FormData
  >(isEdit ? updatePersonnelAction : createPersonnelAction, { ok: false });

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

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

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {isEdit && person ? (
        <input type="hidden" name="personnelId" value={person.id} />
      ) : null}

      <Section title="هویت فردی">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="نام"
            name="firstName"
            required
            defaultValue={person?.firstName ?? ""}
          />
          <TextField
            label="نام خانوادگی"
            name="lastName"
            required
            defaultValue={person?.lastName ?? ""}
          />
          <TextField
            label="کد ملی"
            name="nationalCode"
            required
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            defaultValue={person?.nationalCode ?? ""}
          />
          <TextField
            label="شماره پرسنلی"
            name="personnelCode"
            dir="ltr"
            inputMode="numeric"
            defaultValue={person?.personnelCode ?? ""}
          />
          <TextField
            label="نام پدر"
            name="fatherName"
            defaultValue={person?.fatherName ?? ""}
          />
          <SelectField
            label="جنسیت"
            name="gender"
            items={GENDER_ITEMS}
            defaultValue={person?.gender ?? ""}
          />
          <JalaliDateInput
            id="birthDate"
            name="birthDate"
            label="تاریخ تولد (شمسی)"
            value={person?.birthDate ?? null}
          />
          <TextField
            label="شماره همراه"
            name="mobile"
            dir="ltr"
            inputMode="tel"
            placeholder="09121234567"
            defaultValue={person?.mobile ?? ""}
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
            items={STAFF_CATEGORY_ITEMS}
            defaultValue={person?.staffCategory ?? "school_staff"}
          />
          <TextField
            label="وضعیت اشتغال"
            name="employmentStatus"
            placeholder="شاغل، بازنشسته…"
            defaultValue={person?.employmentStatus ?? "شاغل"}
          />
          <TextField
            label="نوع استخدام"
            name="employmentType"
            placeholder="رسمی، پیمانی…"
            defaultValue={person?.employmentType ?? ""}
          />
          <TextField
            label="وضعیت جاری"
            name="currentStatus"
            defaultValue={person?.currentStatus ?? ""}
          />
          <TextField
            label="حالت اشتغال"
            name="employmentState"
            defaultValue={person?.employmentState ?? ""}
          />
          <TextField
            label="وضعیت حقوق‌بگیری"
            name="payrollStatus"
            defaultValue={person?.payrollStatus ?? ""}
          />
        </ResponsiveFormGrid>
      </Section>

      <Section title="تحصیلات و تخصص">
        <ResponsiveFormGrid columns={3}>
          <TextField
            label="مدرک تحصیلی"
            name="degree"
            defaultValue={person?.degree ?? ""}
          />
          <TextField
            label="رشته تحصیلی"
            name="studyField"
            defaultValue={person?.studyField ?? ""}
          />
          <TextField
            label="رسته"
            name="occupationalCategory"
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
          />
          <TextField
            label="ماه"
            name="serviceMonths"
            type="number"
            min={0}
            max={11}
            dir="ltr"
            defaultValue={person?.serviceMonths?.toString() ?? ""}
          />
          <TextField
            label="روز"
            name="serviceDays"
            type="number"
            min={0}
            max={31}
            dir="ltr"
            defaultValue={person?.serviceDays?.toString() ?? ""}
          />
        </ResponsiveFormGrid>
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
