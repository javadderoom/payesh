"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { Pencil } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_STATUS_LABELS,
  ROLE_TYPE_LABELS,
  ROLE_TYPES,
} from "@/core/domain-constants";
import { normalizeDigits } from "@/core/normalization";
import { updateAssignmentAction, type PersonnelActionState } from "./actions";

const ROLE_ITEMS = ROLE_TYPES.map((role) => ({
  value: role,
  label: ROLE_TYPE_LABELS[role] ?? role,
}));

const STATUS_ITEMS = ASSIGNMENT_STATUSES.map((status) => ({
  value: status,
  label: ASSIGNMENT_STATUS_LABELS[status],
}));

export interface EditableAssignment {
  id: string;
  orgUnitId: string;
  positionId: string | null;
  roleType: string;
  teachingDisciplineId: string | null;
  decreeNumber: string | null;
  obligatedHours: string;
  nonObligatedHours: string;
  status: string;
  notes: string | null;
}

/** Popup editor for updating hours, unit, role, discipline, decree, or status of an existing assignment. */
export function EditAssignmentDialog({
  personnelId,
  assignment,
  orgUnits,
  positions,
  disciplines,
}: {
  personnelId: string;
  assignment: EditableAssignment;
  orgUnits: readonly { id: string; name: string }[];
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(updateAssignmentAction, { ok: false });

  useEffect(() => {
    if (state.ok) {
      toast.success("ابلاغ ویرایش شد.");
      setError("");
      setOpen(false);
    } else if (state.error) {
      setError(state.error);
    }
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ob = Number(normalizeDigits(String(data.get("obligatedHours") ?? "0")));
    const nob = Number(normalizeDigits(String(data.get("nonObligatedHours") ?? "0")));
    if (
      !Number.isFinite(ob) ||
      !Number.isFinite(nob) ||
      ob < 0 ||
      nob < 0 ||
      ob + nob <= 0
    ) {
      setError("مجموع ساعات موظف و غیرموظف باید بیشتر از صفر باشد.");
      return;
    }
    setError("");
    startTransition(() => formAction(data));
  }

  const unitItems = orgUnits.map((unit) => ({
    value: unit.id,
    label: unit.name,
  }));
  const positionItems = [
    { value: "", label: "بدون سمت خاص" },
    ...positions.map((pos) => ({ value: pos.id, label: pos.title })),
  ];
  const disciplineItems = [
    { value: "", label: "بدون رشته" },
    ...disciplines.map((disc) => ({ value: disc.id, label: disc.name })),
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
      >
        <Pencil className="h-3 w-3" aria-hidden="true" />
        ویرایش
      </button>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="ویرایش ابلاغ"
      >
        <form
          key={assignment.id}
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3"
        >
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <input type="hidden" name="personnelId" value={personnelId} />

          <ResponsiveFormGrid>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                واحد سازمانی
              </span>
              <Select
                name="orgUnitId"
                items={unitItems}
                defaultValue={assignment.orgUnitId}
                searchable
                searchPlaceholder="جستجوی نام مدرسه…"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">سمت</span>
              <Select
                name="positionId"
                items={positionItems}
                defaultValue={assignment.positionId ?? ""}
                searchable
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">نوع نقش</span>
              <Select
                name="roleType"
                items={ROLE_ITEMS}
                defaultValue={assignment.roleType}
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
                defaultValue={assignment.teachingDisciplineId ?? ""}
                searchable
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                ساعت موظف
              </span>
              <Input
                name="obligatedHours"
                type="number"
                min={0}
                max={80}
                step="0.5"
                dir="ltr"
                defaultValue={String(Number(assignment.obligatedHours))}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                ساعت غیرموظف
              </span>
              <Input
                name="nonObligatedHours"
                type="number"
                min={0}
                max={80}
                step="0.5"
                dir="ltr"
                defaultValue={String(Number(assignment.nonObligatedHours))}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                شماره ابلاغ
              </span>
              <Input
                name="decreeNumber"
                dir="ltr"
                defaultValue={assignment.decreeNumber ?? ""}
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">وضعیت</span>
              <Select
                name="status"
                items={STATUS_ITEMS}
                defaultValue={assignment.status}
                size="lg"
              />
            </label>
          </ResponsiveFormGrid>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">یادداشت</span>
            <Input
              name="notes"
              defaultValue={assignment.notes ?? ""}
              size="lg"
            />
          </label>

          <FieldError message={error} />

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="glass"
              size="md"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="filled" size="md" loading={pending}>
              ذخیره تغییرات
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
