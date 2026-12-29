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
  createOrgUnitAction,
  updateOrgUnitAction,
  type OrgUnitFormState,
} from "./actions";
import { OrgUnitFormSections } from "./components/org-unit-form-sections";
import {
  mapServerOrgUnitError,
  validateOrgUnitForm,
  type OrgUnitCatalogOptions,
  type OrgUnitFormData,
  type OrgUnitFormProps,
} from "./components/org-unit-form-shared";

export type { OrgUnitCatalogOptions, OrgUnitFormData, OrgUnitFormProps };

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

  const items = {
    unitType: mergeOptions(
      "unit_type",
      catalogOptions?.unit_type?.length
        ? catalogOptions.unit_type
        : [
            { value: "school", label: "مدرسه" },
            { value: "admin_unit", label: "واحد اداری" },
          ],
      unit?.unitType ?? "school"
    ),
    unitSubtype: mergeOptions(
      "unit_subtype",
      catalogOptions?.unit_subtype,
      unit?.unitSubtype,
      "نامشخص"
    ),
    educationLevel: mergeOptions(
      "education_level",
      catalogOptions?.education_level,
      unit?.educationLevel,
      "نامشخص"
    ),
    modality: mergeOptions(
      "modality",
      catalogOptions?.modality,
      unit?.modality,
      "نامشخص"
    ),
    subModality: mergeOptions(
      "sub_modality",
      catalogOptions?.sub_modality,
      unit?.subModality,
      "نامشخص"
    ),
    governance: mergeOptions(
      "governance_type",
      catalogOptions?.governance_type,
      unit?.governanceType,
      "نامشخص"
    ),
    gender: mergeOptions(
      "gender_type",
      catalogOptions?.gender_type,
      unit?.genderType,
      "نامشخص"
    ),
    shift: mergeOptions(
      "shift_type",
      catalogOptions?.shift_type,
      unit?.shiftType,
      "نامشخص"
    ),
    subShift: mergeOptions(
      "sub_shift_type",
      catalogOptions?.sub_shift_type,
      unit?.subShiftType,
      "نامشخص"
    ),
    location: mergeOptions(
      "location_type",
      catalogOptions?.location_type,
      unit?.locationType,
      "نامشخص"
    ),
    annex: mergeOptions(
      "annex_status",
      catalogOptions?.annex_status,
      unit?.annexStatus,
      "نامشخص"
    ),
    complex: mergeOptions(
      "complex_type",
      catalogOptions?.complex_type,
      unit?.complexType,
      "نامشخص"
    ),
    activityStatus: mergeOptions(
      "activity_status",
      catalogOptions?.activity_status,
      unit?.activityStatus ?? (unit?.isActive === false ? "غیرفعال" : "فعال"),
      "نامشخص"
    ),
    parentSchool: [
      { value: "", label: "بدون مدرسه مادر (مستقل)" },
      ...parentSchoolOptions
        .filter((option) => option.id !== unit?.id)
        .map((option) => ({
          value: option.id,
          label: option.unitCode
            ? `${option.name} (${option.unitCode})`
            : option.name,
        })),
    ],
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {mode === "edit" && unit ? (
          <input type="hidden" name="id" value={unit.id} />
        ) : null}
        <input type="hidden" name="isShahedMarker" value="1" />
        <input type="hidden" name="isQuranicMarker" value="1" />

        <OrgUnitFormSections
          unit={unit}
          fieldErrors={fieldErrors}
          clearError={clearError}
          selectedOverrides={selectedOverrides}
          onOverrideChange={(fieldName, value) =>
            setSelectedOverrides((p) => ({ ...p, [fieldName]: value }))
          }
          quickAddHandler={quickAddHandler}
          items={items}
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
