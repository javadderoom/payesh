"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { UserPlus } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";
import { createUserAction, type AdminUsersActionState } from "./actions";

function validateCreateUserForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  if (!str("fullName")) errors.fullName = "نام و نام خانوادگی الزامی است.";
  if (!str("username")) errors.username = "نام کاربری الزامی است.";

  const nid = str("nationalCode");
  if (!nid) {
    errors.nationalCode = "کد ملی الزامی است.";
  } else if (!validateIranianNationalCode(nid).valid) {
    errors.nationalCode = "کد ملی معتبر نیست؛ ۱۰ رقم صحیح وارد کنید.";
  }

  const mobile = str("mobile");
  if (!mobile) {
    errors.mobile = "شماره همراه الزامی است.";
  } else if (!validateIranianMobile(mobile).valid) {
    errors.mobile = "شماره همراه معتبر نیست؛ نمونه درست: 09121234567";
  }

  const pwd = str("temporaryPassword");
  if (!pwd) {
    errors.temporaryPassword = "رمز موقت الزامی است.";
  } else if (pwd.length < 8) {
    errors.temporaryPassword = "رمز موقت باید حداقل ۸ کاراکتر باشد.";
  }

  if (!str("roleId")) errors.roleId = "انتخاب نقش الزامی است.";

  return errors;
}

/** Trigger button + glass popup to create a local user account. */
export function CreateUserForm({
  roles,
}: {
  roles: readonly { id: string; title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<
    AdminUsersActionState,
    FormData
  >(createUserAction, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("کاربر ساخته شد؛ رمز را در اولین ورود عوض می‌کند.");
      formRef.current?.reset();
      setFieldErrors({});
      setOpen(false);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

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
    if (!nextOpen) setFieldErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const errors = validateCreateUserForm(data);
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
        onOpenChange={handleOpenChange}
        title="ساخت کاربر جدید"
        description="رمز موقت باید در اولین ورود توسط کاربر تغییر داده شود."
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-3"
        >
          <ResponsiveFormGrid>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  نام و نام خانوادگی
                </span>
                <Input
                  name="fullName"
                  aria-invalid={fieldErrors.fullName ? "true" : undefined}
                  onValueChange={() => clearError("fullName")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.fullName} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  نام کاربری
                </span>
                <Input
                  name="username"
                  dir="ltr"
                  aria-invalid={fieldErrors.username ? "true" : undefined}
                  onValueChange={() => clearError("username")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.username} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  کد ملی
                </span>
                <Input
                  name="nationalCode"
                  dir="ltr"
                  inputMode="numeric"
                  aria-invalid={fieldErrors.nationalCode ? "true" : undefined}
                  onValueChange={() => clearError("nationalCode")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.nationalCode} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  شماره همراه
                </span>
                <Input
                  name="mobile"
                  dir="ltr"
                  inputMode="tel"
                  aria-invalid={fieldErrors.mobile ? "true" : undefined}
                  onValueChange={() => clearError("mobile")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.mobile} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  رمز موقت
                </span>
                <Input
                  name="temporaryPassword"
                  type="password"
                  dir="ltr"
                  aria-invalid={
                    fieldErrors.temporaryPassword ? "true" : undefined
                  }
                  onValueChange={() => clearError("temporaryPassword")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.temporaryPassword} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-slate-700">نقش</span>
                <Select
                  name="roleId"
                  items={roleItems}
                  onValueChange={() => clearError("roleId")}
                  size="lg"
                />
              </label>
              <FieldError message={fieldErrors.roleId} />
            </div>
          </ResponsiveFormGrid>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => handleOpenChange(false)}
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
