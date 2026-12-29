"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Button } from "glisse";
import { QuickAddCatalogDialog } from "@/components/ui/quick-add-catalog-dialog";
import { toast } from "@/components/ui/toast";
import {
  buildSelectOptionsWithCurrent,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import {
  createPersonnelAction,
  updatePersonnelAction,
  type PersonnelFormState,
} from "./actions";
import { PersonnelCoreSections } from "./components/personnel-form-sections";
import {
  mapServerPersonnelError,
  validatePersonnelForm,
  type PersonnelCatalogOptions,
  type PersonnelFormPerson,
  type PersonnelFormProps,
} from "./components/personnel-form-shared";
import { PersonnelQualificationsSection } from "./components/personnel-qualifications-section";

export type {
  PersonnelCatalogOptions,
  PersonnelFormPerson,
  PersonnelFormProps,
};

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

  const items = {
    staffCategory: mergeOptions(
      "staff_category",
      catalogOptions?.staff_category?.length
        ? catalogOptions.staff_category
        : [
            { value: "school_staff", label: "کادر مدرسه" },
            { value: "admin_staff", label: "کادر اداری" },
            { value: "both", label: "هر دو" },
          ],
      person?.staffCategory ?? "school_staff"
    ),
    gender: mergeOptions(
      "person_gender",
      catalogOptions?.person_gender,
      person?.gender,
      "نامشخص"
    ),
    employmentStatus: mergeOptions(
      "employment_status",
      catalogOptions?.employment_status,
      person?.employmentStatus ?? "شاغل"
    ),
    employmentType: mergeOptions(
      "employment_type",
      catalogOptions?.employment_type,
      person?.employmentType,
      "نامشخص"
    ),
    currentStatus: mergeOptions(
      "current_status",
      catalogOptions?.current_status,
      person?.currentStatus,
      "نامشخص"
    ),
    employmentState: mergeOptions(
      "employment_state",
      catalogOptions?.employment_state,
      person?.employmentState,
      "نامشخص"
    ),
    payrollStatus: mergeOptions(
      "payroll_status",
      catalogOptions?.payroll_status,
      person?.payrollStatus,
      "نامشخص"
    ),
    degree: mergeOptions(
      "degree",
      catalogOptions?.degree,
      person?.degree,
      "نامشخص"
    ),
    occupationalCategory: mergeOptions(
      "occupational_category",
      catalogOptions?.occupational_category,
      person?.occupationalCategory,
      "نامشخص"
    ),
    primaryJobFamily: mergeOptions(
      "job_family",
      catalogOptions?.job_family,
      person?.primaryJobFamily,
      "نامشخص"
    ),
    currentJobFamily: mergeOptions(
      "job_family",
      catalogOptions?.job_family,
      person?.currentJobFamily,
      "نامشخص"
    ),
    teachingJobFamily: mergeOptions(
      "job_family",
      catalogOptions?.job_family,
      person?.teachingJobFamily,
      "نامشخص"
    ),
    primaryPostTitle: mergeOptions(
      "post_title",
      catalogOptions?.post_title,
      person?.primaryPostTitle,
      "نامشخص"
    ),
    educationalPostTitle: mergeOptions(
      "post_title",
      catalogOptions?.post_title,
      person?.educationalPostTitle,
      "نامشخص"
    ),
    position: [
      { value: "", label: "بدون سمت پایه" },
      ...positions.map((position) => ({
        value: position.id,
        label: position.title,
      })),
    ],
    discipline: [
      { value: "", label: "بدون رشته" },
      ...disciplines.map((discipline) => ({
        value: discipline.id,
        label: discipline.name,
      })),
    ],
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {isEdit && person ? (
          <input type="hidden" name="personnelId" value={person.id} />
        ) : null}

        <PersonnelCoreSections
          person={person}
          fieldErrors={fieldErrors}
          clearError={clearError}
          selectedOverrides={selectedOverrides}
          onOverrideChange={(fieldName, value) =>
            setSelectedOverrides((p) => ({ ...p, [fieldName]: value }))
          }
          quickAddHandler={quickAddHandler}
          items={items}
        />

        <PersonnelQualificationsSection
          disciplines={disciplines}
          selectedRoles={selectedRoles}
          onToggleRole={(role) =>
            setSelectedRoles((prev) =>
              prev.includes(role)
                ? prev.filter((item) => item !== role)
                : [...prev, role]
            )
          }
          selectedDisciplines={selectedDisciplines}
          onToggleDiscipline={(id) =>
            setSelectedDisciplines((prev) =>
              prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
            )
          }
        />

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
