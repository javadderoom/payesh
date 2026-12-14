import type { ReactNode } from "react";
import Link from "next/link";
import { Activity, CircleAlert } from "lucide-react";
import { Button, Glass } from "glisse";

/**
 * Shared chrome for every signed-out page: brand header, the glass card and
 * the access note. Keeps login, forgot-password and change-password identical.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5">
      <header className="flex flex-col items-center gap-2 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-600/25 ring-1 ring-white/50">
          <Activity className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="space-y-0.5">
          <p className="text-lg font-bold tracking-tight text-slate-900">
            سامانه پایش
          </p>
          <p className="text-xs text-slate-500">
            مدیریت منابع انسانی اداره آموزش و پرورش منطقه
          </p>
        </div>
      </header>

      <Glass
        className="relative w-full overflow-hidden rounded-[28px] border border-white/60 p-6 sm:p-8"
        style={{
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -1px 0 rgba(255,255,255,0.35), 0 30px 80px -40px rgba(2,32,71,0.45)",
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-28 rounded-t-[28px] bg-gradient-to-b from-white/60 to-transparent"
        />
        <div className="relative">{children}</div>
      </Glass>

      <p className="text-[11px] text-slate-500">
        دسترسی مخصوص کارکنان اداره است.
      </p>
    </div>
  );
}

/** Page title and one-line explainer, identical on every auth screen. */
export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <header className="space-y-1">
      <h1 className="text-lg font-bold text-slate-900">{title}</h1>
      <p className="text-[13px] leading-6 text-slate-500">{children}</p>
    </header>
  );
}

/** Full-width primary action, so every auth form submits the same way. */
export function AuthSubmit({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant="filled"
      size="lg"
      loading={loading}
      tint="#0b6bcb"
      className="min-h-11 w-full font-semibold"
    >
      {children}
    </Button>
  );
}

/** Quiet text link for switching between the signed-out pages. */
export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-center text-[13px] font-medium text-sky-800/80 transition-colors hover:text-sky-900 hover:underline"
    >
      {children}
    </Link>
  );
}

/** Soft amber note, e.g. the development-only OTP hint. */
export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-amber-50/80 px-3 py-2 text-xs leading-5 text-amber-800 ring-1 ring-amber-200/70">
      {children}
    </p>
  );
}

/** Label + control, with the same spacing on every auth form. `dir` sets the
 *  direction of the control itself (Latin text and digits read LTR, so their
 *  icon sits on the left), while the Persian label keeps the page's RTL flow. */
export function AuthField({
  label,
  dir,
  children,
}: {
  label: string;
  dir?: "ltr";
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-slate-700">{label}</span>
      <div dir={dir}>{children}</div>
    </label>
  );
}

/** Inline error chip shown above the submit button. */
export function AuthError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-red-50/80 px-3 py-2 text-[13px] leading-5 text-red-700 ring-1 ring-red-200/70"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
