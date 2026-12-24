"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import { PERMISSIONS } from "@/core/rbac/permissions";
import { saveRole } from "@/modules/admin/service";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface RoleActionState {
  ok: boolean;
  error?: string;
  timestamp?: number;
}

export async function saveRoleAction(
  _prev: RoleActionState,
  formData: FormData
): Promise<RoleActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "id") || undefined;
  const permissions = formData
    .getAll("permissions")
    .filter(
      (value): value is (typeof PERMISSIONS)[number] =>
        typeof value === "string" &&
        PERMISSIONS.includes(value as (typeof PERMISSIONS)[number])
    );

  if (permissions.length === 0) {
    return { ok: false, error: "انتخاب حداقل یک مجوز الزامی است." };
  }

  try {
    await saveRole(
      user,
      {
        id,
        key: field(formData, "key"),
        title: field(formData, "title"),
        description: field(formData, "description") || undefined,
        permissions,
      },
      await requestIp()
    );
    revalidatePath("/admin/roles");
    revalidatePath("/admin/users");
    return { ok: true, timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin save role") };
  }
}
