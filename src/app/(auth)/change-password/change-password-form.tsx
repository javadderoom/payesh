"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "glisse";
import { KeyRound, LockKeyhole } from "lucide-react";
import { toast } from "@/components/ui/toast";
import {
  AuthCard,
  AuthField,
  AuthHeading,
  AuthSubmit,
} from "../auth-card";

interface ApiReply {
  ok: boolean;
  message?: string;
}

export function ChangePasswordForm({ mustChange }: { mustChange: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("همه فیلدها را تکمیل کنید.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("رمز جدید و تکرار آن یکسان نیستند.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = (await response.json()) as ApiReply;
      if (!response.ok || !payload.ok) {
        toast.error(payload.message ?? "تغییر رمز ناموفق بود.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <AuthHeading title="تغییر رمز عبور">
          {mustChange
            ? "برای ادامه، ابتدا باید رمز عبور خود را تغییر دهید."
            : "رمز فعلی و رمز جدید خود را وارد کنید."}
        </AuthHeading>

        <div className="flex flex-col gap-3.5">
          <AuthField label="رمز عبور فعلی" dir="ltr">
            <Input
              type="password"
              value={currentPassword}
              onValueChange={setCurrentPassword}
              autoComplete="current-password"
              icon={<LockKeyhole className="h-4 w-4" aria-hidden="true" />}
              placeholder="رمز فعلی خود را وارد کنید"
              size="lg"
              required
              className="min-h-11 w-full"
            />
          </AuthField>

          <AuthField label="رمز عبور جدید" dir="ltr">
            <Input
              type="password"
              value={newPassword}
              onValueChange={setNewPassword}
              autoComplete="new-password"
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              placeholder="حداقل ۸ کاراکتر"
              size="lg"
              required
              className="min-h-11 w-full"
            />
          </AuthField>

          <AuthField label="تکرار رمز جدید" dir="ltr">
            <Input
              type="password"
              value={confirmPassword}
              onValueChange={setConfirmPassword}
              autoComplete="new-password"
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              placeholder="رمز جدید را دوباره وارد کنید"
              size="lg"
              required
              className="min-h-11 w-full"
            />
          </AuthField>
        </div>

        <AuthSubmit loading={loading}>ذخیره رمز جدید</AuthSubmit>
      </form>
    </AuthCard>
  );
}
