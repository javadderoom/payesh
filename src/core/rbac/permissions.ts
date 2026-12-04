import type { SessionUser } from "@/core/auth/types";

export const PERMISSIONS = [
  "org_units:view",
  "org_units:edit",
  "personnel:view",
  "personnel:edit",
  "reports:view",
  "reports:export",
  "admin:manage_users_roles",
  "admin:manage_catalogs",
  "admin:view_audit_logs",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "احراز هویت الزامی است.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "شما مجوز انجام این عملیات را ندارید.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class ValidationError extends Error {
  readonly status = 422;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = "رکورد مورد نظر یافت نشد.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  readonly status = 409;
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

/** Check whether an authenticated SessionUser holds a specific permission. */
export function hasPermission(
  user: SessionUser | null | undefined,
  permission: PermissionKey
): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}

/** Enforce authentication and authorization on server boundaries. */
export function requirePermission(
  user: SessionUser | null | undefined,
  permission: PermissionKey
): asserts user is SessionUser {
  if (!user) {
    throw new UnauthorizedError();
  }
  if (!user.permissions.includes(permission)) {
    throw new ForbiddenError();
  }
}

/** Enforce authentication only (e.g. shared catalog reads for logged-in staff). */
export function requireAuthenticated(
  user: SessionUser | null | undefined
): asserts user is SessionUser {
  if (!user) {
    throw new UnauthorizedError();
  }
}
