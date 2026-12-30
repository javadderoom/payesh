import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import {
  hashPassword,
  validatePasswordStrength,
} from "@/core/auth/password";
import { revokeAllUserSessions } from "@/core/auth/session";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { rethrowUniqueConflict } from "@/core/db/errors";
import { roles, userRoles, users } from "@/core/db/schema";
import {
  normalizeDigits,
  normalizePersianText,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";
import {
  ConflictError,
  NotFoundError,
  PERMISSIONS,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v).toLowerCase())
    .refine((v) => /^[a-z0-9_.-]{3,32}$/.test(v), {
      message: "نام کاربری باید بین ۳ تا ۳۲ کاراکتر مجاز انگلیسی باشد.",
    }),
  nationalCode: z.string().trim(),
  mobile: z.string().trim(),
  fullName: z.string().trim().min(2).max(160).transform(normalizePersianText),
  temporaryPassword: z.string(),
  roleIds: z.array(z.string().uuid()).min(1, "انتخاب حداقل یک نقش الزامی است."),
});

const saveRoleSchema = z.object({
  id: z.string().uuid().optional(),
  key: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v).toLowerCase())
    .refine((v) => /^[a-z0-9_]{2,64}$/.test(v), {
      message: "کلید نقش باید با حروف انگلیسی کوچک و زیرخط باشد.",
    }),
  title: z.string().trim().min(2).max(120).transform(normalizePersianText),
  description: z
    .string()
    .trim()
    .max(500)
    .transform(normalizePersianText)
    .optional(),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});

const uuidSchema = z.string().uuid("شناسه کاربر نامعتبر است.");

function assertUserId(userId: string) {
  parseOrThrow(uuidSchema, userId);
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(res.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  }
  return res.data;
}

export interface SafeUserView {
  id: string;
  username: string;
  nationalCode: string;
  mobile: string;
  fullName: string;
  mustChangePassword: boolean;
  isActive: boolean;
  totpEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  roleIds: string[];
  roleKeys: string[];
  roleTitles: string[];
}

export async function listUsers(
  actor: SessionUser | null | undefined
): Promise<SafeUserView[]> {
  requirePermission(actor, "admin:manage_users_roles");

  const userRows = await db
    .select({
      id: users.id,
      username: users.username,
      nationalCode: users.nationalCode,
      mobile: users.mobile,
      fullName: users.fullName,
      mustChangePassword: users.mustChangePassword,
      isActive: users.isActive,
      totpEnabled: users.totpEnabled,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(isNull(users.deletedAt))
    .orderBy(asc(users.fullName));

  const userIds = userRows.map((u) => u.id);
  const roleLinks =
    userIds.length > 0
      ? await db
          .select({
            userId: userRoles.userId,
            roleId: roles.id,
            roleKey: roles.key,
            roleTitle: roles.title,
          })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(inArray(userRoles.userId, userIds))
      : [];

  const rolesByUser = new Map<
    string,
    { roleIds: string[]; roleKeys: string[]; roleTitles: string[] }
  >();
  for (const link of roleLinks) {
    const bucket = rolesByUser.get(link.userId) ?? {
      roleIds: [],
      roleKeys: [],
      roleTitles: [],
    };
    bucket.roleIds.push(link.roleId);
    bucket.roleKeys.push(link.roleKey);
    bucket.roleTitles.push(link.roleTitle);
    rolesByUser.set(link.userId, bucket);
  }

  return userRows.map((u) => {
    const r = rolesByUser.get(u.id) ?? {
      roleIds: [],
      roleKeys: [],
      roleTitles: [],
    };
    return { ...u, ...r };
  });
}

export async function createUserByAdmin(
  actor: SessionUser | null | undefined,
  input: z.input<typeof createUserSchema>,
  ipAddress?: string
): Promise<SafeUserView> {
  requirePermission(actor, "admin:manage_users_roles");
  const data = parseOrThrow(createUserSchema, input);

  const ncCheck = validateIranianNationalCode(data.nationalCode);
  if (!ncCheck.valid) {
    throw new ValidationError("کد ملی واردشده معتبر نیست.");
  }

  const mobileCheck = validateIranianMobile(data.mobile);
  if (!mobileCheck.valid) {
    throw new ValidationError("شماره همراه باید در قالب 09xxxxxxxxx باشد.");
  }

  const strength = validatePasswordStrength(data.temporaryPassword);
  if (!strength.valid) {
    throw new ValidationError(strength.errors[0] ?? "رمز عبور موقت ضعیف است.");
  }

  const duplicate = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        or(
          eq(users.username, data.username),
          eq(users.nationalCode, ncCheck.normalized),
          eq(users.mobile, mobileCheck.normalized)
        ),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  if (duplicate.length > 0) {
    throw new ConflictError(
      "کاربری با این نام کاربری، کد ملی یا شماره همراه از قبل وجود دارد."
    );
  }

  const targetRoles = await db
    .select()
    .from(roles)
    .where(inArray(roles.id, data.roleIds));
  if (targetRoles.length !== new Set(data.roleIds).size) {
    throw new ValidationError("یک یا چند نقش انتخاب‌شده معتبر نیستند.");
  }

  const passwordHash = await hashPassword(data.temporaryPassword);

  const created = await db
    .transaction(async (tx) => {
      const [u] = await tx
        .insert(users)
        .values({
          username: data.username,
          nationalCode: ncCheck.normalized,
          mobile: mobileCheck.normalized,
          fullName: data.fullName,
          passwordHash,
          mustChangePassword: true,
          isActive: true,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning({
          id: users.id,
          username: users.username,
          nationalCode: users.nationalCode,
          mobile: users.mobile,
          fullName: users.fullName,
          mustChangePassword: users.mustChangePassword,
          isActive: users.isActive,
          totpEnabled: users.totpEnabled,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        });

      if (targetRoles.length > 0) {
        await tx.insert(userRoles).values(
          targetRoles.map((role) => ({
            userId: u.id,
            roleId: role.id,
          }))
        );
      }

      return u;
    })
    .catch((err) =>
      rethrowUniqueConflict(
        err,
        "کاربری با این نام کاربری، کد ملی یا شماره همراه از قبل وجود دارد."
      )
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "user.create",
    module: "admin",
    entityId: created.id,
    metadata: {
      username: created.username,
      roleKeys: targetRoles.map((r) => r.key),
    },
    ipAddress,
  });

  return {
    ...created,
    roleIds: targetRoles.map((r) => r.id),
    roleKeys: targetRoles.map((r) => r.key),
    roleTitles: targetRoles.map((r) => r.title),
  };
}

export async function updateUserRoles(
  actor: SessionUser | null | undefined,
  userId: string,
  roleIds: string[],
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_users_roles");
  assertUserId(userId);
  if (roleIds.length === 0) {
    throw new ValidationError("انتخاب حداقل یک نقش الزامی است.");
  }

  const [targetUser] = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  if (!targetUser) {
    throw new NotFoundError("کاربر مورد نظر یافت نشد.");
  }

  const uniqueRoleIds = Array.from(new Set(roleIds));
  const targetRoles = await db
    .select()
    .from(roles)
    .where(inArray(roles.id, uniqueRoleIds));
  if (targetRoles.length !== uniqueRoleIds.length) {
    throw new ValidationError("یک یا چند نقش انتخاب‌شده معتبر نیستند.");
  }

  await db.transaction(async (tx) => {
    // Serialize concurrent role edits and never strip the last administrator.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");

    const currentRoleRows = await tx
      .select({ permissions: roles.permissions })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));
    const currentlyHasAdmin = currentRoleRows.some((r) =>
      r.permissions.includes("admin:manage_users_roles")
    );
    const willHaveAdmin = targetRoles.some((r) =>
      r.permissions.includes("admin:manage_users_roles")
    );
    if (currentlyHasAdmin && !willHaveAdmin) {
      const otherAdmins = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(
          and(
            ne(userRoles.userId, userId),
            eq(users.isActive, true),
            isNull(users.deletedAt),
            sql`${roles.permissions} @> ARRAY['admin:manage_users_roles']::text[]`
          )
        )
        .limit(1);
      if (otherAdmins.length === 0) {
        throw new ValidationError(
          "امکان حذف آخرین دسترسی مدیریت کاربران و نقش‌ها وجود ندارد؛ ابتدا نقش مدیر را به کاربر دیگری بدهید."
        );
      }
    }

    await tx.delete(userRoles).where(eq(userRoles.userId, userId));
    if (uniqueRoleIds.length > 0) {
      await tx
        .insert(userRoles)
        .values(uniqueRoleIds.map((roleId) => ({ userId, roleId })));
    }
    await tx
      .update(users)
      .set({ updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(users.id, userId));
  });

  await logAuditEvent({
    actorId: actor.id,
    action: "user.roles_update",
    module: "admin",
    entityId: userId,
    metadata: {
      username: targetUser.username,
      roleKeys: targetRoles.map((r) => r.key),
    },
    ipAddress,
  });
}

export async function deactivateUser(
  actor: SessionUser | null | undefined,
  userId: string,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_users_roles");
  assertUserId(userId);
  if (actor.id === userId) {
    throw new ValidationError("امکان غیرفعال‌سازی حساب کاربری خودتان وجود ندارد.");
  }

  const targetUser = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .for("update")
      .limit(1);
    if (!row) {
      throw new NotFoundError("کاربر مورد نظر یافت نشد.");
    }

    const userRoleRows = await tx
      .select({ permissions: roles.permissions })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));
    const holdsAdmin = userRoleRows.some((r) =>
      r.permissions.includes("admin:manage_users_roles")
    );
    if (holdsAdmin) {
      const otherAdmins = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(
          and(
            ne(userRoles.userId, userId),
            eq(users.isActive, true),
            isNull(users.deletedAt),
            sql`${roles.permissions} @> ARRAY['admin:manage_users_roles']::text[]`
          )
        )
        .limit(1);
      if (otherAdmins.length === 0) {
        throw new ValidationError(
          "امکان غیرفعال‌سازی آخرین مدیر سامانه وجود ندارد؛ ابتدا این دسترسی را به کاربر دیگری بدهید."
        );
      }
    }

    await tx
      .update(users)
      .set({ isActive: false, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(users.id, userId));

    return row;
  });

  await revokeAllUserSessions(userId);

  await logAuditEvent({
    actorId: actor.id,
    action: "user.deactivate",
    module: "admin",
    entityId: userId,
    metadata: { username: targetUser.username },
    ipAddress,
  });
}

export async function activateUser(
  actor: SessionUser | null | undefined,
  userId: string,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_users_roles");
  assertUserId(userId);

  const [targetUser] = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  if (!targetUser) {
    throw new NotFoundError("کاربر مورد نظر یافت نشد.");
  }

  await db
    .update(users)
    .set({
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
      updatedBy: actor.id,
    })
    .where(eq(users.id, userId));

  await logAuditEvent({
    actorId: actor.id,
    action: "user.activate",
    module: "admin",
    entityId: userId,
    metadata: { username: targetUser.username },
    ipAddress,
  });
}

export async function resetUserPasswordByAdmin(
  actor: SessionUser | null | undefined,
  userId: string,
  temporaryPassword: string,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_users_roles");
  assertUserId(userId);

  const strength = validatePasswordStrength(temporaryPassword);
  if (!strength.valid) {
    throw new ValidationError(strength.errors[0] ?? "رمز عبور موقت ضعیف است.");
  }

  const [targetUser] = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  if (!targetUser) {
    throw new NotFoundError("کاربر مورد نظر یافت نشد.");
  }

  const newHash = await hashPassword(temporaryPassword);

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
      updatedBy: actor.id,
    })
    .where(eq(users.id, userId));

  await revokeAllUserSessions(userId);

  await logAuditEvent({
    actorId: actor.id,
    action: "user.password_admin_reset",
    module: "admin",
    entityId: userId,
    metadata: { username: targetUser.username },
    ipAddress,
  });
}

export async function listRoles(actor: SessionUser | null | undefined) {
  requirePermission(actor, "admin:manage_users_roles");
  return db.select().from(roles).orderBy(asc(roles.title));
}

export async function saveRole(
  actor: SessionUser | null | undefined,
  input: z.input<typeof saveRoleSchema>,
  ipAddress?: string
) {
  requirePermission(actor, "admin:manage_users_roles");
  const data = parseOrThrow(saveRoleSchema, input);
  const uniquePerms = Array.from(new Set(data.permissions));

  if (data.id) {
    const [existing] = await db
      .select()
      .from(roles)
      .where(eq(roles.id, data.id))
      .limit(1);
    if (!existing) {
      throw new NotFoundError("نقش مورد نظر یافت نشد.");
    }
    if (
      existing.permissions.includes("admin:manage_users_roles") &&
      !uniquePerms.includes("admin:manage_users_roles")
    ) {
      const otherAdminRoles = await db
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(
          and(
            ne(roles.id, data.id),
            eq(users.isActive, true),
            isNull(users.deletedAt),
            sql`${roles.permissions} @> ARRAY['admin:manage_users_roles']::text[]`
          )
        )
        .limit(1);
      if (otherAdminRoles.length === 0) {
        throw new ValidationError(
          "امکان حذف آخرین دسترسی مدیریت کاربران و نقش‌ها وجود ندارد؛ ابتدا این مجوز را به نقش فعال دیگری بدهید."
        );
      }
    }

    const [updated] = await db
      .update(roles)
      .set({
        title: data.title,
        description: data.description ?? null,
        permissions: uniquePerms,
        updatedAt: new Date(),
      })
      .where(eq(roles.id, data.id))
      .returning();

    await logAuditEvent({
      actorId: actor.id,
      action: "role.update",
      module: "admin",
      entityId: updated.id,
      metadata: { key: updated.key, permissions: updated.permissions },
      ipAddress,
    });
    return updated;
  }

  const duplicate = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.key, data.key))
    .limit(1);
  if (duplicate.length > 0) {
    throw new ConflictError("نقشی با این کلید قبلاً وجود دارد.");
  }

  const [created] = await db
    .insert(roles)
    .values({
      key: data.key,
      title: data.title,
      description: data.description ?? null,
      permissions: uniquePerms,
      isSystem: false,
    })
    .returning()
    .catch((err) =>
      rethrowUniqueConflict(err, "نقشی با این کلید قبلاً وجود دارد.")
    );

  await logAuditEvent({
    actorId: actor.id,
    action: "role.create",
    module: "admin",
    entityId: created.id,
    metadata: { key: created.key, permissions: created.permissions },
    ipAddress,
  });

  return created;
}
