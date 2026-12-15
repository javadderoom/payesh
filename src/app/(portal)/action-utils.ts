import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/core/rbac/permissions";

/** Read a trimmed string field from FormData. */
export function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Known domain errors carry a safe Persian message; anything else stays generic. */
export function actionError(err: unknown, context: string): string {
  if (
    err instanceof UnauthorizedError ||
    err instanceof ForbiddenError ||
    err instanceof ValidationError ||
    err instanceof NotFoundError ||
    err instanceof ConflictError
  ) {
    return err.message;
  }
  console.error(`${context} failed`, err);
  return "خطای غیرمنتظره رخ داد؛ دوباره تلاش کنید.";
}
