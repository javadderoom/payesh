"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Glass, Input } from "glisse";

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
    <Glass className="rounded-3xl p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">تغییر رمز عبور</h1>
          <p className="text-sm text-slate-600">
            {mustChange
              ? "برای ادامه، ابتدا باید رمز عبور خود را تغییر دهید."
              : "رمز فعلی و رمز جدید خود را وارد کنید."}
          </p>
        </header>

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          رمز عبور فعلی
          <Input
            type="password"
            value={currentPassword}
            onValueChange={setCurrentPassword}
            autoComplete="current-password"
            size="lg"
            required
            style={{ minHeight: 44 }}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          رمز عبور جدید
          <Input
            type="password"
            value={newPassword}
            onValueChange={setNewPassword}
            autoComplete="new-password"
            size="lg"
            required
            style={{ minHeight: 44 }}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          تکرار رمز جدید
          <Input
            type="password"
            value={confirmPassword}
            onValueChange={setConfirmPassword}
            autoComplete="new-password"
            size="lg"
            required
            style={{ minHeight: 44 }}
          />
        </label>

        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="filled"
          size="lg"
          loading={loading}
          className="min-h-[44px]"
        >
          ذخیره رمز جدید
        </Button>
      </form>
    </Glass>
  );
}
