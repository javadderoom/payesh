"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Glass, Input } from "glisse";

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
    <Glass className="rounded-3xl p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">ورود به سامانه پایش</h1>
          <p className="text-sm text-slate-600">
            با شناسه کاربری یا کد ملی وارد شوید.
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

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          رمز عبور
          <Input
            type="password"
            value={password}
            onValueChange={setPassword}
            autoComplete="current-password"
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
          ورود
        </Button>

        <Link
          href="/forgot-password"
          className="text-center text-sm text-sky-700 hover:underline"
        >
          رمز عبور را فراموش کرده‌اید؟
        </Link>
      </form>
    </Glass>
  );
}
