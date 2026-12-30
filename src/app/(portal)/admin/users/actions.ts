"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  activateUser,
  createUserByAdmin,
  deactivateUser,
  resetUserPasswordByAdmin,
  updateUserRoles,
} from "@/modules/admin/service";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface AdminUsersActionState {
  ok: boolean;
  error?: string;
  message?: string;
  timestamp?: number;
}

const createUserFormSchema = z.object({
  fullName: z.string().min(2, "نام و نام خانوادگی الزامی است."),
  username: z.string().min(3, "نام کاربری حداقل ۳ کاراکتر است."),
  nationalCode: z.string().min(1, "کد ملی الزامی است."),
  mobile: z.string().min(1, "شماره همراه الزامی است."),
  temporaryPassword: z.string().min(1, "رمز موقت الزامی است."),
  roleId: z.string().uuid("نقش را انتخاب کنید."),
});

/** Create a user with an initial password and one role. */
export async function createUserAction(
  _prev: AdminUsersActionState,
  formData: FormData
): Promise<AdminUsersActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = createUserFormSchema.safeParse({
    fullName: field(formData, "fullName"),
    username: field(formData, "username"),
    nationalCode: field(formData, "nationalCode"),
    mobile: field(formData, "mobile"),
    temporaryPassword: field(formData, "temporaryPassword"),
    roleId: field(formData, "roleId"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    const { roleId, ...rest } = parsed.data;
    await createUserByAdmin(
      user,
      { ...rest, roleIds: [roleId] },
      await requestIp()
    );
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin create user") };
  }
}

const toggleUserSchema = z.object({
  userId: z.string().uuid("شناسه کاربر نامعتبر است."),
  isActive: z.enum(["true", "false"]),
});

/** Activate or deactivate one user account. */
export async function toggleUserActiveAction(
  _prev: AdminUsersActionState,
  formData: FormData
): Promise<AdminUsersActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = toggleUserSchema.safeParse({
    userId: field(formData, "userId"),
    isActive: field(formData, "isActive"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    const ip = await requestIp();
    const willDeactivate = parsed.data.isActive === "true";
    if (willDeactivate) {
      await deactivateUser(user, parsed.data.userId, ip);
    } else {
      await activateUser(user, parsed.data.userId, ip);
    }
    revalidatePath("/admin/users");
    return {
      ok: true,
      message: willDeactivate ? "کاربر غیرفعال شد." : "کاربر فعال شد.",
      timestamp: Date.now(),
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin toggle user") };
  }
}

/** Replace the assigned roles for a user account. */
export async function updateUserRolesAction(
  userId: string,
  roleIds: string[]
): Promise<AdminUsersActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await updateUserRoles(user, userId, roleIds, await requestIp());
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin update user roles") };
  }
}

/** Set a new temporary password for a user and revoke active sessions. */
export async function resetUserPasswordAction(
  userId: string,
  temporaryPassword: string
): Promise<AdminUsersActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await resetUserPasswordByAdmin(
      user,
      userId,
      temporaryPassword,
      await requestIp()
    );
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin reset user password") };
  }
}
