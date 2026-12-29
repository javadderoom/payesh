/**
 * Audit module options shared by the server page (label lookup) and the
 * client filter form. Kept in a plain module: a constant imported from a
 * `"use client"` file reaches server components as a client reference,
 * not as the value itself.
 */
export const AUDIT_MODULES = [
  { value: "", label: "همه ماژول‌ها" },
  { value: "auth", label: "احراز هویت" },
  { value: "admin", label: "مدیریت" },
  { value: "catalogs", label: "کاتالوگ‌ها" },
  { value: "org_units", label: "واحدهای سازمانی" },
  { value: "personnel", label: "پرسنل" },
  { value: "hr_indexes", label: "شاخص‌های نیروی انسانی" },
  { value: "reporting", label: "گزارش‌ها" },
] satisfies { value: string; label: string }[];
