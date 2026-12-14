"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { Input } from "glisse";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import {
  AuthCard,
  AuthError,
  AuthField,
  AuthHeading,
  AuthLink,
  AuthNotice,
  AuthSubmit,
} from "../auth-card";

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
          <AuthHeading title="بازنشانی رمز عبور">
            شناسه کاربری یا کد ملی خود را وارد کنید تا کد تایید پیامک شود.
          </AuthHeading>

          <AuthField label="شناسه کاربری یا کد ملی">
            <Input
              value={identifier}
              onValueChange={setIdentifier}
              autoComplete="username"
              dir="ltr"
              icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
              placeholder="مثلاً k.mohammadi یا ۱۲۳۴۵۶۷۸۹۰"
              size="lg"
              required
              className="min-h-11 w-full"
            />
          </AuthField>

          {error ? <AuthError message={error} /> : null}

          <AuthSubmit loading={loading}>دریافت کد تایید</AuthSubmit>

          <AuthLink href="/login">بازگشت به ورود</AuthLink>
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="flex flex-col gap-5">
          <AuthHeading title="تعیین رمز جدید">{notice}</AuthHeading>
          {devOtp ? (
            <AuthNotice>
              کد تایید در محیط توسعه:{" "}
              <span dir="ltr" className="inline-block font-bold tracking-widest">
                {devOtp}
              </span>
            </AuthNotice>
          ) : null}

          <div className="flex flex-col gap-3.5">
            <AuthField label="کد تایید پیامک‌شده">
              <Input
                value={code}
                onValueChange={setCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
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
                dir="ltr"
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
                dir="ltr"
                icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                placeholder="رمز جدید را دوباره وارد کنید"
                size="lg"
                required
                className="min-h-11 w-full"
              />
            </AuthField>
          </div>

          {error ? <AuthError message={error} /> : null}

          <AuthSubmit loading={loading}>ثبت رمز جدید</AuthSubmit>

          <AuthLink href="/login">بازگشت به ورود</AuthLink>
        </form>
      )}
    </AuthCard>
  );
}
