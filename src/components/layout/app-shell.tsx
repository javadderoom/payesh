"use client";

import type { ReactNode } from "react";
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

export interface AppNavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  /** Hidden unless the signed-in user holds this permission. */
  permission?: string;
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

  const visibleItems = navItems.filter(
    (item) => !item.permission || user.permissions?.includes(item.permission)
  );

  async function handleLogout() {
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
          <SidebarGroup>
            <SidebarGroupLabel>بخش‌ها</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleItems.map((item) => (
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
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>خروج</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex items-center gap-3 border-b border-slate-200/70 bg-white/70 px-4 py-3 backdrop-blur">
          <SidebarTrigger />
          <h1 className="text-sm font-semibold text-slate-800">{title}</h1>
          <span className="ms-auto text-xs text-slate-500">{user.fullName}</span>
        </header>
        <div className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
