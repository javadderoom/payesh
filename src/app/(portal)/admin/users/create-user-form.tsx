"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button, Input } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { createUserAction, type AdminUsersActionState } from "./actions";

/** Trigger button + glass popup to create a local user account. */
export function CreateUserForm({
  roles,
}: {
  roles: readonly { id: string; title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<
    AdminUsersActionState,
    FormData
  >(createUserAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("کاربر ساخته شد؛ رمز را در اولین ورود عوض می‌کند.");
      formRef.current?.reset();
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  const roleItems = [
    { value: "", label: "انتخاب نقش" },
    ...roles.map((role) => ({
      value: role.id,
      label: role.title,
    })),
  ];

  return (
    <>
      <Button
        type="button"
        variant="filled"
        size="md"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        ساخت کاربر جدید
      </Button>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="ساخت کاربر جدید"
        description="رمز موقت باید در اولین ورود توسط کاربر تغییر داده شود."
      >
        <form ref={formRef} action={formAction} className="flex flex-col gap-3">
          <ResponsiveFormGrid>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                نام و نام خانوادگی
              </span>
              <Input name="fullName" required size="lg" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                نام کاربری
              </span>
              <Input name="username" required dir="ltr" size="lg" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                کد ملی
              </span>
              <Input
                name="nationalCode"
                required
                dir="ltr"
                inputMode="numeric"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                شماره همراه
              </span>
              <Input
                name="mobile"
                required
                dir="ltr"
                inputMode="tel"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                رمز موقت
              </span>
              <Input
                name="temporaryPassword"
                type="password"
                required
                dir="ltr"
                size="lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">نقش</span>
              <Select name="roleId" items={roleItems} size="lg" />
            </label>
          </ResponsiveFormGrid>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => setOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="filled" size="lg" loading={pending}>
              ساخت کاربر
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
