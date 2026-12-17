import Link from "next/link";

const ADMIN_LINKS = [
  { href: "/admin/users", label: "کاربران" },
  { href: "/admin/roles", label: "نقش‌ها" },
  { href: "/admin/catalogs", label: "کاتالوگ‌ها" },
  { href: "/admin/audit-logs", label: "لاگ ممیزی" },
];

/** Shared tab strip across the admin pages. Each page still guards itself. */
export function AdminNav() {
  return (
    <nav aria-label="بخش مدیریت" className="flex flex-wrap gap-2 text-xs">
      {ADMIN_LINKS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="rounded-full bg-white/45 px-3 py-1.5 font-medium text-slate-600 ring-1 ring-white/60 backdrop-blur transition-colors hover:text-slate-900 hover:ring-white"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
