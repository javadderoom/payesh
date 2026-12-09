import type { z } from "zod";
import { ValidationError } from "@/core/rbac/permissions";
import { PERSONNEL_ROLE_TYPES } from "./validators";

export type RoleType = (typeof PERSONNEL_ROLE_TYPES)[number];

/** Parse with a Zod schema and surface the first issue as a domain error. */
export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new ValidationError(
      res.error.issues[0]?.message ?? "ورودی نامعتبر است."
    );
  }
  return res.data;
}
