"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { saveAssignmentsAction, type PersonnelActionState } from "./actions";

const ROLE_ITEMS = ROLE_TYPES.map((role) => ({
  value: role,
  label: ROLE_TYPE_LABELS[role] ?? role,
}));

export interface AssignmentRowsFormProps {
  personnelId: string;
  academicYearId: string;
  orgUnits: readonly { id: string; name: string }[];
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
}

/**
 * Several assignment rows in one submit, so a simultaneous principal +
 * teacher decree is a single form instead of two round trips.
 */
export function AssignmentRowsForm({
  personnelId,
  academicYearId,
  orgUnits,
  positions,
  disciplines,
}: AssignmentRowsFormProps) {
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(saveAssignmentsAction, { ok: false });
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<number[]>([0]);
  const nextKey = useRef(1);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("ابلاغ‌ها ثبت شدند.");
      formRef.current?.reset();
      setRows([nextKey.current++]);
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  const unitItems = [
    { value: "", label: "انتخاب واحد سازمانی" },
    ...orgUnits.map((unit) => ({
      value: unit.id,
      label: unit.name,
    })),
  ];
  const positionItems = [
    { value: "", label: "بدون سمت خاص" },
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

  const MAX_ROWS = 10;
  const addRow = () =>
    setRows((prev) =>
      prev.length < MAX_ROWS ? [...prev, nextKey.current++] : prev
    );
  const removeRow = (key: number) =>
    setRows((prev) => (prev.length > 1 ? prev.filter((row) => row !== key) : prev));

  return (
    <>
      <Button
        type="button"
        variant="filled"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        افزودن ابلاغ
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="افزودن ابلاغ (چند ردیف هم‌زمان)"
      >
        <form
          ref={formRef}
          action={formAction}
          noValidate
          className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto pe-1"
        >
          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant="glass"
              size="sm"
              onClick={addRow}
              disabled={rows.length >= MAX_ROWS}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              ردیف
            </Button>
          </div>

      <input type="hidden" name="personnelId" value={personnelId} />
      <input type="hidden" name="academicYearId" value={academicYearId} />
      <input type="hidden" name="rowCount" value={rows.length} />

      {rows.map((key, index) => (
        <fieldset
          key={key}
          className="glass-inset space-y-3 rounded-xl p-3"
        >
          <legend className="px-1 text-[11px] font-medium text-slate-500">
            ردیف {index + 1}
          </legend>

          <ResponsiveFormGrid columns={3}>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                واحد سازمانی
              </span>
              <Select
                name={`row${index}_orgUnitId`}
                items={unitItems}
                searchable
                searchPlaceholder="جستجوی نام مدرسه…"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                سمت
              </span>
              <Select
                name={`row${index}_positionId`}
                items={positionItems}
                defaultValue=""
                searchable
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                نوع نقش
              </span>
              <Select
                name={`row${index}_roleType`}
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
                name={`row${index}_disciplineId`}
                items={disciplineItems}
                defaultValue=""
                searchable
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                ساعت موظف
              </span>
              <Input
                name={`row${index}_obligatedHours`}
                type="number"
                min={0}
                max={80}
                step="0.5"
                dir="ltr"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                ساعت غیرموظف
              </span>
              <Input
                name={`row${index}_nonObligatedHours`}
                type="number"
                min={0}
                max={80}
                step="0.5"
                dir="ltr"
                size="lg"
              />
            </label>
          </ResponsiveFormGrid>

          {rows.length > 1 ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              destructive
              onClick={() => removeRow(key)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              حذف ردیف
            </Button>
          ) : null}
        </fieldset>
      ))}

          <Button
            type="submit"
            variant="filled"
            size="lg"
            loading={pending}
            className="self-start"
          >
            ثبت ابلاغ‌ها
          </Button>
        </form>
      </FormDialog>
    </>
  );
}
