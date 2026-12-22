"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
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
      setOpen(false);
      if (isEditing) {
        router.replace(`/org-units/${orgUnitId}`);
      } else {
        formRef.current?.reset();
      }
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, isEditing, router, orgUnitId]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen && isEditing) {
      router.replace(`/org-units/${orgUnitId}`);
    }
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
        <form ref={formRef} action={formAction} className="flex flex-col gap-3">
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
                required
                defaultValue={editing?.hours ?? ""}
                placeholder="مثلاً 24"
                size="lg"
              />
            </label>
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
                defaultValue={editing?.headcount ?? ""}
                size="lg"
              />
            </label>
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
