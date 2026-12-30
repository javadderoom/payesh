"use client";

import { useState, useTransition, type FormEvent } from "react";
import { KeyRound, Shield } from "lucide-react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import {
  resetUserPasswordAction,
  updateUserRolesAction,
} from "./actions";

/** Popups to edit a user's assigned roles or reset their password. */
export function UserRowActions({
  userId,
  fullName,
  roleIds,
  allRoles,
}: {
  userId: string;
  fullName: string;
  roleIds: readonly string[];
  allRoles: readonly { id: string; title: string }[];
}) {
  const [rolesOpen, setRolesOpen] = useState(false);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([...roleIds]);
  const [rolesError, setRolesError] = useState("");

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [pending, startTransition] = useTransition();

  function handleSaveRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedRoleIds.length === 0) {
      setRolesError("انتخاب حداقل یک نقش الزامی است.");
      return;
    }
    setRolesError("");
    startTransition(async () => {
      const res = await updateUserRolesAction(userId, selectedRoleIds);
      if (res.ok) {
        toast.success("نقش‌های کاربر به‌روزرسانی شد.");
        setRolesOpen(false);
      } else {
        setRolesError(res.error ?? "به‌روزرسانی نقش‌ها ناموفق بود.");
      }
    });
  }

  function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setPasswordError("رمز عبور موقت باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    setPasswordError("");
    startTransition(async () => {
      const res = await resetUserPasswordAction(userId, newPassword);
      if (res.ok) {
        toast.success("رمز موقت ثبت شد و کاربر در ورود بعدی ملزم به تغییر آن است.");
        setNewPassword("");
        setPasswordOpen(false);
      } else {
        setPasswordError(res.error ?? "بازنشانی رمز ناموفق بود.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setSelectedRoleIds([...roleIds]);
          setRolesError("");
          setRolesOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
      >
        <Shield className="h-3 w-3" aria-hidden="true" />
        نقش‌ها
      </button>
      <button
        type="button"
        onClick={() => {
          setNewPassword("");
          setPasswordError("");
          setPasswordOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <KeyRound className="h-3 w-3" aria-hidden="true" />
        بازنشانی رمز
      </button>

      <FormDialog
        open={rolesOpen}
        onOpenChange={setRolesOpen}
        title={`ویرایش نقش‌های ${fullName}`}
      >
        <form onSubmit={handleSaveRoles} noValidate className="space-y-3">
          <div className="space-y-1.5">
            {allRoles.map((role) => {
              const checked = selectedRoleIds.includes(role.id);
              return (
                <label
                  key={role.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl bg-white/60 px-3 py-2 text-sm text-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      if (rolesError) setRolesError("");
                      setSelectedRoleIds((prev) =>
                        prev.includes(role.id)
                          ? prev.filter((item) => item !== role.id)
                          : [...prev, role.id]
                      );
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-sky-700"
                  />
                  {role.title}
                </label>
              );
            })}
          </div>
          <FieldError message={rolesError} />
          <Button type="submit" variant="filled" size="lg" loading={pending}>
            ذخیره نقش‌ها
          </Button>
        </form>
      </FormDialog>

      <FormDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
        title={`بازنشانی رمز عبور ${fullName}`}
      >
        <form onSubmit={handleResetPassword} noValidate className="space-y-3">
          <div className="space-y-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                رمز عبور موقت جدید
              </span>
              <Input
                type="password"
                dir="ltr"
                value={newPassword}
                onValueChange={(val) => {
                  setNewPassword(val);
                  if (passwordError) setPasswordError("");
                }}
                placeholder="حداقل ۸ کاراکتر"
                size="lg"
                aria-invalid={Boolean(passwordError)}
              />
            </label>
            <FieldError message={passwordError} />
          </div>
          <Button type="submit" variant="filled" size="lg" loading={pending}>
            ثبت رمز موقت
          </Button>
        </form>
      </FormDialog>
    </div>
  );
}
