"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input } from "glisse";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { createUserAction, type AdminUsersActionState } from "./actions";

/** Create a local user account with one role and a temporary password. */
export function CreateUserForm({
  roles,
}: {
  roles: readonly { id: string; title: string }[];
}) {
  const [state, formAction, pending] = useActionState<
    AdminUsersActionState,
    FormData
  >(createUserAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("کاربر ساخته شد؛ رمز را در اولین ورود عوض می‌کند.");
      formRef.current?.reset();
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
    <form
      ref={formRef}
      action={formAction}
      className="glass-panel flex flex-col gap-3 rounded-2xl p-4"
    >
      <h2 className="text-sm font-semibold text-slate-800">ساخت کاربر جدید</h2>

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
          <span className="text-[13px] font-medium text-slate-700">کد ملی</span>
          <Input name="nationalCode" required dir="ltr" inputMode="numeric" size="lg" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            شماره همراه
          </span>
          <Input name="mobile" required dir="ltr" inputMode="tel" size="lg" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">
            رمز موقت
          </span>
          <Input name="temporaryPassword" type="password" required dir="ltr" size="lg" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">نقش</span>
          <Select name="roleId" items={roleItems} size="lg" />
        </label>
      </ResponsiveFormGrid>

      <Button
        type="submit"
        variant="filled"
        size="lg"
        loading={pending}
        className="self-start"
      >
        ساخت کاربر
      </Button>
    </form>
  );
}
