"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGrid, LogOut } from "lucide-react";
import { Sheet } from "glisse";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { groupNavItems, type AppNavItem } from "./app-shell";

export interface MobileTabBarProps {
  navItems: readonly AppNavItem[];
  fullName: string;
}

/** How many sections the phone dock shows; the rest live in the menu sheet. */
const MAX_TABS = 4;

/**
 * The phone dock: a floating glass tab bar with the four main sections and a
 * raised centre button that opens a bottom sheet for everything that does not
 * fit, plus signing out.
 */
export function MobileTabBar({ navItems, fullName }: MobileTabBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const tabs = navItems.slice(0, MAX_TABS);
  const dockedWithChildren = tabs.filter((item) => item.children?.length);
  const overflowGroups = groupNavItems([
    ...dockedWithChildren,
    ...navItems.slice(MAX_TABS),
  ]);
  const rightSide = tabs.slice(0, Math.ceil(tabs.length / 2));
  const leftSide = tabs.slice(Math.ceil(tabs.length / 2));

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  function navigate(href: string) {
    setOpen(false);
    router.push(href);
  }

  async function handleLogout() {
    setConfirmLogout(false);
    setOpen(false);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        toast.error("خروج از حساب ناموفق بود؛ دوباره تلاش کنید.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("خطا در ارتباط با سرور هنگام خروج.");
    }
  }

  const initial = fullName.trim().charAt(0);

  return (
    <nav
      aria-label="منوی پایین صفحه"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
    >
      <div className="dock-bar relative flex items-center rounded-[26px] px-1.5 py-1.5">
        {rightSide.map((item) => (
          <DockTab
            key={item.href}
            item={item}
            active={isActive(item.href)}
            onNavigate={navigate}
          />
        ))}

        {/* Room for the raised centre button, so it never covers a tab. */}
        <span aria-hidden="true" className="w-14 shrink-0" />

        {leftSide.map((item) => (
          <DockTab
            key={item.href}
            item={item}
            active={isActive(item.href)}
            onNavigate={navigate}
          />
        ))}

        <button
          type="button"
          aria-label="منو"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-[calc(50%+1.1rem)] items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-600/35 ring-4 ring-white/75 transition-transform active:scale-95"
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="منو"
        handle
        closeButton
        fullWidth
      >
        <div className="flex flex-col gap-4 p-4 pb-8">
          <div className="glass-inset flex items-center gap-3 rounded-2xl p-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-600/10 text-sm font-bold text-sky-700">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">
                {fullName}
              </p>
              <p className="text-[11px] text-slate-500">حساب کاربری</p>
            </div>
          </div>

          {overflowGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1.5">
              <p className="px-1 text-[11px] font-medium text-slate-500">
                {group.label}
              </p>
              {group.items.map((item) => (
                <div key={item.href} className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => navigate(item.href)}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className="glass-inset flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-white/70"
                  >
                    <span className="text-slate-500">{item.icon}</span>
                    {item.label}
                  </button>
                  {item.children?.length ? (
                    <div className="ms-5 flex flex-col gap-1 border-s border-slate-300/60 ps-2">
                      {item.children.map((child) => (
                        <button
                          key={child.href}
                          type="button"
                          onClick={() => navigate(child.href)}
                          aria-current={pathname === child.href ? "page" : undefined}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white/60"
                        >
                          <span className="text-slate-400">{child.icon}</span>
                          {child.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ))}

          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            خروج از حساب
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="خروج از حساب"
        description="از حساب کاربری خارج می‌شوید؟ برای ادامه باید دوباره وارد شوید."
        confirmLabel="بله، خروج"
        destructive
        onConfirm={handleLogout}
      />
    </nav>
  );
}

function DockTab({
  item,
  active,
  onNavigate,
}: {
  item: AppNavItem;
  active: boolean;
  onNavigate: (href: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(item.href)}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[10px] font-medium transition-colors ${
        active ? "text-sky-700" : "text-slate-500"
      }`}
    >
      <span
        className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
          active ? "bg-sky-600/12 ring-1 ring-sky-600/15" : ""
        }`}
      >
        {item.icon}
      </span>
      <span className="leading-none">{item.shortLabel ?? item.label}</span>
    </button>
  );
}
