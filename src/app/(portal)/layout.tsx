import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentUser } from "@/core/auth/auth-service";
import { visiblePortalNav } from "./portal-nav";

/**
 * Session guard for every signed-in page: anonymous visitors go to the login
 * page, and a user who still must change the initial password goes there
 * first. Per-page RBAC stays in each page.
 */
export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <div data-theme="light" className="min-h-screen bg-slate-100">
      <AppShell
        user={{
          fullName: user.fullName,
          roleKeys: user.roleKeys,
          permissions: user.permissions,
        }}
        navItems={visiblePortalNav(user.permissions)}
      >
        {children}
      </AppShell>
    </div>
  );
}
