import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-theme="light"
      className="auth-stage relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[32rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-sky-400/35 via-indigo-300/30 to-rose-300/35 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-1/3 h-96 w-96 rounded-full bg-sky-300/50 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-44 left-1/3 h-96 w-96 rounded-full bg-indigo-300/40 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/3 -left-24 h-72 w-72 rounded-full bg-rose-200/40 blur-3xl"
      />
      <main className="relative w-full max-w-md">{children}</main>
    </div>
  );
}
