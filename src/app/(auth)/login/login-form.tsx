"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Input } from "glisse";
import { KeyRound, UserRound } from "lucide-react";
import { AuthCard, AuthError, AuthField } from "../auth-card";

interface LoginResponse {
  ok: boolean;
  message?: string;
  user?: { mustChangePassword?: boolean };
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const payload = (await response.json()) as LoginResponse;
      if (!response.ok || !payload.ok) {
        setError(payload.message ?? "ورود ناموفق بود.");
        return;
      }
      router.push(
        payload.user?.mustChangePassword ? "/change-password" : nextPath
      );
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
          <h1 className="text-lg font-bold text-slate-900">ورود به حساب</h1>
          <p className="text-[13px] leading-6 text-slate-500">
            برای ادامه، شناسه کاربری یا کد ملی و رمز عبور خود را وارد کنید.
          </p>
        </header>

        <div className="flex flex-col gap-3.5">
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

          <AuthField label="رمز عبور">
            <Input
              type="password"
              value={password}
              onValueChange={setPassword}
              autoComplete="current-password"
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              placeholder="رمز عبور خود را وارد کنید"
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
          ورود
        </Button>

        <Link
          href="/forgot-password"
          className="text-center text-[13px] font-medium text-sky-800/80 transition-colors hover:text-sky-900 hover:underline"
        >
          رمز عبور را فراموش کرده‌اید؟
        </Link>
      </form>
    </AuthCard>
  );
}
