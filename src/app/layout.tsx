import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/toast";
import { DevAgentation } from "./dev-agentation";
import "./globals.css";

// Nonce-based CSP requires per-request rendering so Next can stamp the nonce
// on its inline scripts; this admin app is session-backed and dynamic anyway.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پایش | سامانه یکپارچه اداره آموزش و پرورش منطقه",
  description:
    "سامانه یکپارچه مدیریت اطلاعات واحدهای سازمانی، پرسنل، ابلاغ‌ها و تراز نیروی انسانی",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen antialiased selection:bg-sky-100 selection:text-sky-900">
        {children}
        <ToastProvider />
        {process.env.NODE_ENV === "development" && <DevAgentation />}
      </body>
    </html>
  );
}
