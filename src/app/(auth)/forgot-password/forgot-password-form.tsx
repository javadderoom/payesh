"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "glisse";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { AuthCard, AuthError, AuthField } from "../auth-card";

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
    <AuthCard>
      {step === "request" ? (
        <form onSubmit={handleRequest} className="flex flex-col gap-5">
          <header className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">بازنشانی رمز عبور</h1>
            <p className="text-[13px] leading-6 text-slate-500">
              شناسه کاربری یا کد ملی خود را وارد کنید تا کد تایید پیامک شود.
            </p>
          </header>

          <AuthField label="شناسه کاربری یا کد ملی">
            <Input
              value={identifier}
              onValueChange={setIdentifier}
              autoComplete="username"
              icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
              placeholder="مثلاً k.mohammadi یا ۱۲۳۴۵۶۷۸۹۰"
              size="lg"
              required
              className="min-h-11 w-full"
            />
          </AuthField>

          {error ? <AuthError message={error} /> : null}

          <Button
            type="submit"
            variant="filled"
            size="lg"
            loading={loading}
            tint="#0b6bcb"
            className="min-h-11 w-full font-semibold"
          >
            دریافت کد تایید
          </Button>

          <Link
            href="/login"
            className="text-center text-[13px] font-medium text-sky-800/80 transition-colors hover:text-sky-900 hover:underline"
          >
            بازگشت به ورود
          </Link>
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="flex flex-col gap-5">
          <header className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">تعیین رمز جدید</h1>
            <p className="text-[13px] leading-6 text-slate-500">{notice}</p>
            {devOtp ? (
              <p className="mt-1 rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/70">
                کد تایید در محیط توسعه:{" "}
                <span className="font-bold tracking-widest">{devOtp}</span>
              </p>
            ) : null}
          </header>

          <div className="flex flex-col gap-3.5">
            <AuthField label="کد تایید پیامک‌شده">
              <Input
                value={code}
                onValueChange={setCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                placeholder="کد ۶ رقمی"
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
            ثبت رمز جدید
          </Button>

          <Link
            href="/login"
            className="text-center text-[13px] font-medium text-sky-800/80 transition-colors hover:text-sky-900 hover:underline"
          >
            بازگشت به ورود
          </Link>
        </form>
      )}
    </AuthCard>
  );
}
