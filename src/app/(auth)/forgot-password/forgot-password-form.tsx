"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import Link from "next/link";
import { Button, Glass, Input } from "glisse";

interface ApiReply {
  ok: boolean;
  message?: string;
  devOtp?: string;
}

export function ForgotPasswordForm() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function post(url: string, body: Record<string, string>): Promise<ApiReply> {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as ApiReply;
  }

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const reply = await post("/api/auth/forgot-password", { identifier });
      if (!reply.ok) {
        setError(reply.message ?? "درخواست بازنشانی ناموفق بود.");
        return;
      }
      setNotice(reply.message ?? "اگر کاربر وجود داشته باشد، کد تایید ارسال شد.");
      setDevOtp(reply.devOtp ?? null);
      setStep("confirm");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("رمز جدید و تکرار آن یکسان نیستند.");
      return;
    }
    setLoading(true);
    try {
      const reply = await post("/api/auth/reset-password", {
        identifier,
        code,
        newPassword,
      });
      if (!reply.ok) {
        setError(reply.message ?? "بازنشانی رمز ناموفق بود.");
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Glass className="rounded-3xl p-6 sm:p-8">
      {step === "request" ? (
        <form onSubmit={handleRequest} className="flex flex-col gap-4">
          <header className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">بازنشانی رمز عبور</h1>
            <p className="text-sm text-slate-600">
              شناسه کاربری یا کد ملی خود را وارد کنید تا کد تایید پیامک شود.
            </p>
          </header>

          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            شناسه کاربری یا کد ملی
            <Input
              value={identifier}
              onValueChange={setIdentifier}
              autoComplete="username"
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
            دریافت کد تایید
          </Button>

          <Link href="/login" className="text-center text-sm text-sky-700 hover:underline">
            بازگشت به ورود
          </Link>
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="flex flex-col gap-4">
          <header className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">تعیین رمز جدید</h1>
            <p className="text-sm text-slate-600">{notice}</p>
            {devOtp ? (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                کد تایید در محیط توسعه: <span className="font-bold">{devOtp}</span>
              </p>
            ) : null}
          </header>

          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            کد تایید پیامک‌شده
            <Input
              value={code}
              onValueChange={setCode}
              inputMode="numeric"
              autoComplete="one-time-code"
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
            ثبت رمز جدید
          </Button>
        </form>
      )}
    </Glass>
  );
}
