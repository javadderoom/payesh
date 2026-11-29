import type { Metadata } from "next";
import { Agentation } from "agentation";
import "./globals.css";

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
        {process.env.NODE_ENV === "development" && <Agentation />}
      </body>
    </html>
  );
}
