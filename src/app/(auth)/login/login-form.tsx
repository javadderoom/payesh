"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "glisse";
import { KeyRound, UserRound } from "lucide-react";
import { toast } from "@/components/ui/toast";
import {
  AuthCard,
  AuthField,
  AuthHeading,
  AuthLink,
  AuthSubmit,
} from "../auth-card";

interface LoginResponse {
  ok: boolean;
  message?: string;
  user?: { mustChangePassword?: boolean };
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("شناسه کاربری و رمز عبور را وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const payload = (await response.json()) as LoginResponse;
      if (!response.ok || !payload.ok) {
        toast.error(payload.message ?? "ورود ناموفق بود.");
        return;
      }
      router.push(
        payload.user?.mustChangePassword ? "/change-password" : nextPath
      );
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
        <AuthHeading title="ورود به حساب">
          برای ادامه، شناسه کاربری یا کد ملی و رمز عبور خود را وارد کنید.
        </AuthHeading>

        <div className="flex flex-col gap-3.5">
          <AuthField label="شناسه کاربری یا کد ملی" dir="ltr">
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

          <AuthField label="رمز عبور" dir="ltr">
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

        <AuthSubmit loading={loading}>ورود</AuthSubmit>

        <AuthLink href="/forgot-password">رمز عبور را فراموش کرده‌اید؟</AuthLink>
      </form>
    </AuthCard>
  );
}
