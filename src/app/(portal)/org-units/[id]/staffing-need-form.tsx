"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { normalizeDigits } from "@/core/normalization";
import { saveNeedAction, type NeedActionState } from "./actions";

const ROLE_ITEMS = ROLE_TYPES.map((role) => ({
  value: role,
  label: ROLE_TYPE_LABELS[role] ?? role,
}));

export interface StaffingNeedFormProps {
  orgUnitId: string;
  academicYearId: string;
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
  editing?: {
    externalKey: string;
    roleType: string;
    positionId: string;
    disciplineId: string;
    hours: string;
    headcount: string;
    notes: string;
  };
}

function validateNeedForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  const hoursRaw = normalizeDigits(str("requiredHours"));
  if (!hoursRaw) {
    errors.requiredHours = "ساعت مورد نیاز الزامی است.";
  } else {
    const hours = Number(hoursRaw);
    if (Number.isNaN(hours) || hours < 0 || hours > 2000) {
      errors.requiredHours = "ساعت مورد نیاز باید عددی بین ۰ تا ۲۰۰۰ باشد.";
    }
  }

  const headcountRaw = normalizeDigits(str("requiredHeadcount"));
  if (headcountRaw) {
    const hc = Number(headcountRaw);
    if (!Number.isInteger(hc) || hc < 0 || hc > 500) {
      errors.requiredHeadcount = "تعداد نفر باید عدد صحیح بین ۰ تا ۵۰۰ باشد.";
    }
  }

  return errors;
}

/** Trigger button + glass popup to add or edit one hour-based staffing need. */
export function StaffingNeedForm({
  orgUnitId,
  academicYearId,
  positions,
  disciplines,
  editing,
}: StaffingNeedFormProps) {
  const isEditing = Boolean(editing);
  const [open, setOpen] = useState(isEditing);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<NeedActionState, FormData>(
    saveNeedAction,
    { ok: false }
  );
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setOpen(isEditing);
  }, [isEditing]);

  useEffect(() => {
    if (state.ok) {
      toast.success(isEditing ? "نیاز ساعتی به‌روز شد." : "نیاز ساعتی ثبت شد.");
      setFieldErrors({});
      setOpen(false);
      if (isEditing) {
        router.replace(`/org-units/${orgUnitId}`, { scroll: false });
      } else {
        formRef.current?.reset();
      }
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, isEditing, router, orgUnitId]);

  function clearError(name: string) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setFieldErrors({});
      if (isEditing) {
        router.replace(`/org-units/${orgUnitId}`, { scroll: false });
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const errors = validateNeedForm(data);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstKey = Object.keys(errors)[0];
      form.querySelector<HTMLElement>(`[name="${firstKey}"]`)?.focus();
      return;
    }
    setFieldErrors({});
    startTransition(() => {
      formAction(data);
    });
  }

  const positionItems = [
    { value: "", label: "بدون سمت مشخص" },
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
    <>
      <Button
        type="button"
        variant="glass"
        size="md"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        افزودن نیاز ساعتی
      </Button>

      <FormDialog
        open={open}
        onOpenChange={handleOpenChange}
        title={isEditing ? "ویرایش نیاز ساعتی" : "افزودن نیاز ساعتی"}
      >
        <form
          key={
            editing
              ? `edit:${editing.externalKey || `${editing.roleType}:${editing.positionId}:${editing.disciplineId}`}`
              : "new-need"
          }
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="orgUnitId" value={orgUnitId} />
          <input type="hidden" name="academicYearId" value={academicYearId} />

          {editing ? (
            <>
              {editing.externalKey ? (
                <input
                  type="hidden"
                  name="externalKey"
                  value={editing.externalKey}
                />
              ) : null}
              <input type="hidden" name="roleType" value={editing.roleType} />
              <input type="hidden" name="positionId" value={editing.positionId} />
              <input
                type="hidden"
                name="teachingDisciplineId"
                value={editing.disciplineId}
              />
              <p className="glass-inset rounded-xl px-3 py-2 text-[11px] leading-5 text-slate-600">
                نقش، سمت و رشته در ویرایش ثابت‌اند؛ برای تغییرشان نیاز را حذف و
                از نو ثبت کنید.
              </p>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  سمت (اختیاری)
                </span>
                <Select
                  name="positionId"
                  items={positionItems}
                  defaultValue=""
                  size="lg"
                />
                <span className="text-[11px] text-slate-500">
                  در صورت انتخاب سمت، نقش به‌صورت خودکار از کاتالوگ تعیین
                  می‌شود.
                </span>
              </label>
              <ResponsiveFormGrid>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-slate-700">
                    نقش
                  </span>
                  <Select
                    name="roleType"
                    items={ROLE_ITEMS}
                    defaultValue="teacher"
                    size="lg"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-slate-700">
                    رشته تدریس
                  </span>
                  <Select
                    name="teachingDisciplineId"
                    items={disciplineItems}
                    defaultValue=""
                    size="lg"
                  />
                </label>
              </ResponsiveFormGrid>
            </div>
          )}

          <ResponsiveFormGrid>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  ساعت مورد نیاز
                </span>
                <Input
                  name="requiredHours"
                  type="number"
                  min={0}
                  max={2000}
                  step="0.5"
                  dir="ltr"
                  aria-invalid={fieldErrors.requiredHours ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.requiredHours ? "requiredHours-error" : undefined
                  }
                  onValueChange={() => clearError("requiredHours")}
                  defaultValue={editing?.hours ?? ""}
                  placeholder="مثلاً 24"
                  size="lg"
                />
              </label>
              <FieldError
                id="requiredHours-error"
                message={fieldErrors.requiredHours}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  تعداد نفر (اختیاری)
                </span>
                <Input
                  name="requiredHeadcount"
                  type="number"
                  min={0}
                  max={500}
                  step={1}
                  dir="ltr"
                  aria-invalid={fieldErrors.requiredHeadcount ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.requiredHeadcount
                      ? "requiredHeadcount-error"
                      : undefined
                  }
                  onValueChange={() => clearError("requiredHeadcount")}
                  defaultValue={editing?.headcount ?? ""}
                  size="lg"
                />
              </label>
              <FieldError
                id="requiredHeadcount-error"
                message={fieldErrors.requiredHeadcount}
              />
            </div>
          </ResponsiveFormGrid>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              یادداشت (اختیاری)
            </span>
            <textarea
              name="notes"
              rows={2}
              defaultValue={editing?.notes ?? ""}
              className="rounded-xl border border-white/60 bg-white/55 px-3 py-2 text-sm text-slate-800 outline-none backdrop-blur transition-colors placeholder:text-slate-400 focus:border-sky-400"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => handleOpenChange(false)}
            >
              {isEditing ? "لغو ویرایش" : "انصراف"}
            </Button>
            <Button type="submit" variant="filled" size="lg" loading={pending}>
              {isEditing ? "ذخیره تغییرات" : "ثبت نیاز"}
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
