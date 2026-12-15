"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { ROLE_TYPES } from "@/core/domain-constants";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  softDeleteUnitStaffingNeed,
  upsertUnitStaffingNeed,
} from "@/modules/org-units/service";

export interface NeedActionState {
  ok: boolean;
  error?: string;
}

const saveNeedSchema = z.object({
  academicYearId: z.string().uuid("سال تحصیلی نامعتبر است."),
  orgUnitId: z.string().uuid("واحد سازمانی نامعتبر است."),
  roleType: z.enum(ROLE_TYPES, "نوع نقش نامعتبر است."),
  teachingDisciplineId: z.string().uuid("رشته تدریس نامعتبر است.").optional(),
  requiredHours: z
    .string("ساعت مورد نیاز الزامی است.")
    .min(1, "ساعت مورد نیاز الزامی است.")
    .transform(Number)
    .refine(
      (value) => !Number.isNaN(value),
      "ساعت مورد نیاز باید عدد باشد."
    )
    .refine(
      (value) => value >= 0 && value <= 2000,
      "ساعت مورد نیاز باید بین ۰ تا ۲۰۰۰ باشد."
    ),
  requiredHeadcount: z.coerce
    .number("تعداد نفرات باید عدد باشد.")
    .int()
    .min(0)
    .max(500)
    .optional(),
  notes: z.string().max(1000).optional(),
});

const deleteNeedSchema = z.object({
  needId: z.string().uuid("شناسه نیاز نامعتبر است."),
  orgUnitId: z.string().uuid("واحد سازمانی نامعتبر است."),
});

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function requestIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "127.0.0.1";
}

/** Known domain errors carry a safe Persian message; anything else stays generic. */
function actionError(err: unknown): string {
  if (
    err instanceof UnauthorizedError ||
    err instanceof ForbiddenError ||
    err instanceof ValidationError ||
    err instanceof NotFoundError ||
    err instanceof ConflictError
  ) {
    return err.message;
  }
  console.error("org unit staffing action failed", err);
  return "خطای غیرمنتظره رخ داد؛ دوباره تلاش کنید.";
}

/** Create or update one staffing need and refresh the unit page. */
export async function saveNeedAction(
  _prev: NeedActionState,
  formData: FormData
): Promise<NeedActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = saveNeedSchema.safeParse({
    academicYearId: field(formData, "academicYearId"),
    orgUnitId: field(formData, "orgUnitId"),
    roleType: field(formData, "roleType"),
    teachingDisciplineId:
      field(formData, "teachingDisciplineId") || undefined,
    requiredHours: field(formData, "requiredHours"),
    requiredHeadcount: field(formData, "requiredHeadcount") || undefined,
    notes: field(formData, "notes") || undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await upsertUnitStaffingNeed(user, parsed.data, await requestIp());
    revalidatePath(`/org-units/${parsed.data.orgUnitId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err) };
  }
}

/** Soft-delete one staffing need and refresh the unit page. */
export async function deleteNeedAction(
  _prev: NeedActionState,
  formData: FormData
): Promise<NeedActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = deleteNeedSchema.safeParse({
    needId: field(formData, "needId"),
    orgUnitId: field(formData, "orgUnitId"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await softDeleteUnitStaffingNeed(
      user,
      parsed.data.needId,
      await requestIp()
    );
    revalidatePath(`/org-units/${parsed.data.orgUnitId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err) };
  }
}
