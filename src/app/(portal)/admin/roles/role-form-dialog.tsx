"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import { PERMISSIONS } from "@/core/rbac/permissions";
import { PERMISSION_LABELS } from "../permission-labels";
import { saveRoleAction, type RoleActionState } from "./actions";

export interface RoleFormTarget {
  id: string;
  key: string;
  title: string;
  description: string | null;
  permissions: readonly string[];
  isSystem: boolean;
}

/** Popup form to create a custom role or edit permissions of an existing role. */
export function RoleFormDialog({ role }: { role?: RoleFormTarget }) {
  const isEdit = Boolean(role);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedPerms, setSelectedPerms] = useState<string[]>(() => [
    ...(role?.permissions ?? []),
  ]);
  const [state, formAction, pending] = useActionState<RoleActionState, FormData>(
    saveRoleAction,
    { ok: false }
  );

  useEffect(() => {
    if (state.ok && state.timestamp) {
      toast.success(isEdit ? "نقش ویرایش شد." : "نقش جدید ایجاد شد.");
      setErrors({});
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, isEdit]);

  function handleOpen() {
    setSelectedPerms([...(role?.permissions ?? [])]);
    setErrors({});
    setOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const key = String(data.get("key") ?? "").trim();
    const title = String(data.get("title") ?? "").trim();
    const next: Record<string, string> = {};
    if (!/^[a-z0-9_]{2,64}$/.test(key.toLowerCase())) {
      next.key = "کلید نقش باید با حروف انگلیسی کوچک و زیرخط باشد.";
    }
    if (title.length < 2) {
      next.title = "عنوان نقش الزامی است.";
    }
    if (selectedPerms.length === 0) {
      next.permissions = "انتخاب حداقل یک مجوز الزامی است.";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  return (
    <>
      {isEdit ? (
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" />
          ویرایش
        </button>
      ) : (
        <Button type="button" variant="filled" size="md" onClick={handleOpen}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          نقش جدید
        </Button>
      )}

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={isEdit ? `ویرایش نقش: ${role?.title}` : "ایجاد نقش سفارشی"}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {role ? <input type="hidden" name="id" value={role.id} /> : null}
          {isEdit && role ? (
            <input type="hidden" name="key" value={role.key} />
          ) : (
            <div className="space-y-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  کلید نقش (انگلیسی)
                </span>
                <Input
                  name="key"
                  dir="ltr"
                  placeholder="e.g. finance_viewer"
                  size="lg"
                  aria-invalid={Boolean(errors.key)}
                  onValueChange={() => setErrors((p) => ({ ...p, key: "" }))}
                />
              </label>
              <FieldError message={errors.key} />
            </div>
          )}

          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">عنوان نقش</span>
              <Input
                name="title"
                defaultValue={role?.title ?? ""}
                size="lg"
                aria-invalid={Boolean(errors.title)}
                onValueChange={() => setErrors((p) => ({ ...p, title: "" }))}
              />
            </label>
            <FieldError message={errors.title} />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">توضیح</span>
            <Input
              name="description"
              defaultValue={role?.description ?? ""}
              size="lg"
            />
          </label>

          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-slate-700">مجوزها</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {PERMISSIONS.map((perm) => {
                const checked = selectedPerms.includes(perm);
                return (
                  <label
                    key={perm}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs ring-1 ${
                      checked
                        ? "bg-sky-50 font-medium text-sky-800 ring-sky-200"
                        : "bg-white/60 text-slate-700 ring-slate-200/70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="permissions"
                      value={perm}
                      checked={checked}
                      onChange={() => {
                        setErrors((p) => ({ ...p, permissions: "" }));
                        setSelectedPerms((prev) =>
                          prev.includes(perm)
                            ? prev.filter((item) => item !== perm)
                            : [...prev, perm]
                        );
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                    />
                    {PERMISSION_LABELS[perm] ?? perm}
                  </label>
                );
              })}
            </div>
            <FieldError message={errors.permissions} />
          </div>

          <Button type="submit" variant="filled" size="lg" loading={pending}>
            {isEdit ? "ذخیره تغییرات" : "ایجاد نقش"}
          </Button>
        </form>
      </FormDialog>
    </>
  );
}
