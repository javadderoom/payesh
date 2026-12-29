import { z } from "zod";
import { ValidationError } from "@/core/rbac/permissions";

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(res.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  }
  return res.data;
}

export function assertUuid(id: string, message: string): void {
  if (!z.string().uuid().safeParse(id).success) {
    throw new ValidationError(message);
  }
}
