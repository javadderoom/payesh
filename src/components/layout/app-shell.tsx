"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "glisse";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MobileTabBar } from "./mobile-tab-bar";

export interface AppNavItem {
  href: string;
  label: string;
  /** Shorter label for the phone dock; falls back to `label`. */
  shortLabel?: string;
  icon?: ReactNode;
  /** Hidden unless the signed-in user holds this permission. */
  permission?: string;
  /** Hidden unless the signed-in user holds every listed permission. */
  permissions?: readonly string[];
  /** Menu section heading; items without one share the "سایر" group. */
  group?: string;
}

export interface NavGroup {
  label: string;
  items: AppNavItem[];
}

const FALLBACK_NAV_GROUP = "سایر";

/** Split menu entries into sections, keeping the order they first appear in. */
export function groupNavItems(items: readonly AppNavItem[]): NavGroup[] {
  const groups = new Map<string, AppNavItem[]>();
  for (const item of items) {
    const label = item.group ?? FALLBACK_NAV_GROUP;
    const bucket = groups.get(label);
    if (bucket) {
      bucket.push(item);
    } else {
      groups.set(label, [item]);
    }
  }
  return Array.from(groups, ([label, groupItems]) => ({
    label,
    items: groupItems,
  }));
}

export interface AppShellUser {
  fullName: string;
  roleKeys?: readonly string[];
  permissions?: readonly string[];
}

export interface AppShellProps {
  user: AppShellUser;
  navItems: readonly AppNavItem[];
  title?: string;
  children: ReactNode;
}

/** Glass sidebar + content frame shared by every signed-in page. */
export function AppShell({
  user,
  navItems,
  title = "سامانه پایش",
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [confirmLogout, setConfirmLogout] = useState(false);

  const visibleItems = navItems.filter((item) => {
    if (item.permission && !user.permissions?.includes(item.permission)) {
      return false;
    }
    if (
      item.permissions &&
      !item.permissions.every((perm) => user.permissions?.includes(perm))
    ) {
      return false;
    }
    return true;
  });

  async function handleLogout() {
    setConfirmLogout(false);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <SidebarProvider defaultOpen>
      <Sidebar side="start" collapsible="icon">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-2 py-1 text-sm font-semibold text-slate-800">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-xs font-bold text-sky-700">
              پ
            </span>
            <span>پایش</span>
          </div>
        </SidebarHeader>

        <SidebarContent>
          {groupNavItems(visibleItems).map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        onClick={() => router.push(item.href)}
                        aria-current={pathname === item.href ? "page" : undefined}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => setConfirmLogout(true)}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>خروج</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      {/* The content floats exactly like the sidebar panel: the library already
          reserves the sidebar's room with a transparent border, and the margin
          plus the shared radius give both surfaces the same 8px window inset. */}
      <SidebarInset className="m-[var(--lg-sidebar-inset,8px)] min-h-0">
        <div className="portal-pane flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--lg-sidebar-radius,16px)]">
          <header className="flex items-center gap-3 border-b border-white/50 bg-white/30 px-4 py-3">
            <div className="hidden md:block">
              <SidebarTrigger />
            </div>
            <h1 className="text-sm font-semibold text-slate-800">{title}</h1>
            <span className="ms-auto text-xs text-slate-500">{user.fullName}</span>
          </header>
          <div className="w-full flex-1 p-4 sm:p-6">
            {children}
            {/* Clearance for the floating phone dock. */}
            <div className="h-24 md:hidden" aria-hidden="true" />
          </div>
        </div>
      </SidebarInset>

      <MobileTabBar navItems={visibleItems} fullName={user.fullName} />

      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="خروج از حساب"
        description="از حساب کاربری خارج می‌شوید؟ برای ادامه باید دوباره وارد شوید."
        confirmLabel="بله، خروج"
        destructive
        onConfirm={handleLogout}
      />
    </SidebarProvider>
  );
}
