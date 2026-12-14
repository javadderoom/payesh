"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "glisse";
import { KeyRound, LockKeyhole } from "lucide-react";
import { AuthCard, AuthError, AuthField } from "../auth-card";

interface ApiReply {
  ok: boolean;
  message?: string;
}

export function ChangePasswordForm({ mustChange }: { mustChange: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("رمز جدید و تکرار آن یکسان نیستند.");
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
        setError(payload.message ?? "تغییر رمز ناموفق بود.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <header className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">تغییر رمز عبور</h1>
          <p className="text-[13px] leading-6 text-slate-500">
            {mustChange
              ? "برای ادامه، ابتدا باید رمز عبور خود را تغییر دهید."
              : "رمز فعلی و رمز جدید خود را وارد کنید."}
          </p>
        </header>

        <div className="flex flex-col gap-3.5">
          <AuthField label="رمز عبور فعلی">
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

          <AuthField label="رمز عبور جدید">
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

          <AuthField label="تکرار رمز جدید">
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

        {error ? <AuthError message={error} /> : null}

        <Button
          type="submit"
          variant="filled"
          size="lg"
          loading={loading}
          tint="#0b6bcb"
          className="min-h-11 w-full font-semibold"
        >
          ذخیره رمز جدید
        </Button>
      </form>
    </AuthCard>
  );
}
