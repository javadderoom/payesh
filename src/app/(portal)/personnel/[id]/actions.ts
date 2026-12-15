"use server";

import { revalidatePath } from "next/cache";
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
  createAssignment,
  softDeleteAssignment,
} from "@/modules/personnel/assignment-service";
import { upsertPersonnelYearlyProfile } from "@/modules/personnel/yearly-profile-service";
import { requestIp } from "../../request-ip";

export interface PersonnelActionState {
  ok: boolean;
  error?: string;
}

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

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
  console.error("personnel page action failed", err);
  return "خطای غیرمنتظره رخ داد؛ دوباره تلاش کنید.";
}

const yearlyProfileSchema = z.object({
  academicYearId: z.string().uuid("سال تحصیلی نامعتبر است."),
  personnelId: z.string().uuid("پرونده پرسنلی نامعتبر است."),
  obligatedHoursTarget: z
    .string()
    .min(1, "ساعات موظفی الزامی است.")
    .transform(Number)
    .refine((value) => !Number.isNaN(value), "ساعات موظفی باید عدد باشد.")
    .refine(
      (value) => value >= 0 && value <= 60,
      "ساعات موظفی باید بین ۰ تا ۶۰ باشد."
    ),
  reductionReason: z.string().max(160).optional(),
  notes: z.string().max(1000).optional(),
});

/** Save a personnel's yearly obligated-hours target. */
export async function saveYearlyProfileAction(
  _prev: PersonnelActionState,
  formData: FormData
): Promise<PersonnelActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = yearlyProfileSchema.safeParse({
    academicYearId: field(formData, "academicYearId"),
    personnelId: field(formData, "personnelId"),
    obligatedHoursTarget: field(formData, "obligatedHoursTarget"),
    reductionReason: field(formData, "reductionReason") || undefined,
    notes: field(formData, "notes") || undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await upsertPersonnelYearlyProfile(user, parsed.data, await requestIp());
    revalidatePath(`/personnel/${parsed.data.personnelId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err) };
  }
}

const assignmentRowSchema = z.object({
  orgUnitId: z.string().uuid("واحد سازمانی هر ردیف الزامی است."),
  positionId: z.string().uuid("سمت نامعتبر است.").optional(),
  roleType: z.enum(ROLE_TYPES).optional(),
  teachingDisciplineId: z.string().uuid("رشته تدریس نامعتبر است.").optional(),
  obligatedHours: z
    .string()
    .transform(Number)
    .refine((value) => !Number.isNaN(value), "ساعات موظف باید عدد باشد.")
    .refine((value) => value >= 0 && value <= 80, "ساعات موظف نامعتبر است."),
  nonObligatedHours: z
    .string()
    .transform(Number)
    .refine((value) => !Number.isNaN(value), "ساعات غیرموظف باید عدد باشد.")
    .refine(
      (value) => value >= 0 && value <= 80,
      "ساعات غیرموظف نامعتبر است."
    ),
});

/**
 * Create several assignment rows for one person in one submit, so a
 * simultaneous principal + teacher decree takes a single form.
 */
export async function saveAssignmentsAction(
  _prev: PersonnelActionState,
  formData: FormData
): Promise<PersonnelActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const personnelId = field(formData, "personnelId");
  const academicYearId = field(formData, "academicYearId");
  const rowCount = Math.min(10, Math.max(1, Number(field(formData, "rowCount")) || 1));

  const envelope = z
    .object({
      personnelId: z.string().uuid("پرونده پرسنلی نامعتبر است."),
      academicYearId: z.string().uuid("سال تحصیلی نامعتبر است."),
    })
    .safeParse({ personnelId, academicYearId });
  if (!envelope.success) {
    return {
      ok: false,
      error: envelope.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  const rows: z.infer<typeof assignmentRowSchema>[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    const orgUnitId = field(formData, `row${index}_orgUnitId`);
    const obligatedHours = field(formData, `row${index}_obligatedHours`);
    const nonObligatedHours = field(formData, `row${index}_nonObligatedHours`);
    if (!orgUnitId && !obligatedHours && !nonObligatedHours) {
      continue;
    }

    const parsed = assignmentRowSchema.safeParse({
      orgUnitId,
      positionId: field(formData, `row${index}_positionId`) || undefined,
      roleType: field(formData, `row${index}_roleType`) || undefined,
      teachingDisciplineId:
        field(formData, `row${index}_disciplineId`) || undefined,
      obligatedHours: obligatedHours || "0",
      nonObligatedHours: nonObligatedHours || "0",
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: `ردیف ${index + 1}: ${parsed.error.issues[0]?.message ?? "نامعتبر است."}`,
      };
    }
    rows.push(parsed.data);
  }

  if (rows.length === 0) {
    return { ok: false, error: "حداقل یک ردیف ابلاغ را کامل کنید." };
  }

  const ip = await requestIp();
  let saved = 0;
  try {
    for (const row of rows) {
      await createAssignment(
        user,
        {
          academicYearId,
          personnelId,
          orgUnitId: row.orgUnitId,
          positionId: row.positionId,
          roleType: row.roleType,
          teachingDisciplineId: row.teachingDisciplineId,
          obligatedHours: row.obligatedHours,
          nonObligatedHours: row.nonObligatedHours,
        },
        ip
      );
      saved += 1;
    }
    revalidatePath(`/personnel/${personnelId}`);
    return { ok: true };
  } catch (err) {
    revalidatePath(`/personnel/${personnelId}`);
    const message = actionError(err);
    return {
      ok: false,
      error:
        saved > 0
          ? `${saved} ردیف ثبت شد؛ ردیف بعدی: ${message}`
          : message,
    };
  }
}

const deleteAssignmentSchema = z.object({
  assignmentId: z.string().uuid("شناسه ابلاغ نامعتبر است."),
  personnelId: z.string().uuid("پرونده پرسنلی نامعتبر است."),
});

/** Soft-delete one assignment. */
export async function deleteAssignmentAction(
  _prev: PersonnelActionState,
  formData: FormData
): Promise<PersonnelActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = deleteAssignmentSchema.safeParse({
    assignmentId: field(formData, "assignmentId"),
    personnelId: field(formData, "personnelId"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await softDeleteAssignment(
      user,
      parsed.data.assignmentId,
      await requestIp()
    );
    revalidatePath(`/personnel/${parsed.data.personnelId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err) };
  }
}
