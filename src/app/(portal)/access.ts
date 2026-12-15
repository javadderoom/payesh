import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/auth-service";
import type { SessionUser } from "@/core/auth/types";
import { hasPermission, type PermissionKey } from "@/core/rbac/permissions";

/**
 * Shared guard for portal pages: a missing session goes to login and a
 * missing page permission goes back to the dashboard. The portal layout
 * already enforces the session, so this is defense in depth per page.
 */
export async function requirePageUser(
  permission?: PermissionKey
): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (permission && !hasPermission(user, permission)) {
    redirect("/");
  }
  return user;
}
