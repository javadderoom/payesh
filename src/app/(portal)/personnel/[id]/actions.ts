"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ASSIGNMENT_STATUSES, ROLE_TYPES } from "@/core/domain-constants";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  createAssignment,
  softDeleteAssignment,
  updateAssignment,
} from "@/modules/personnel/assignment-service";
import { softDeletePersonnel } from "@/modules/personnel/personnel-service";
import { upsertPersonnelYearlyProfile } from "@/modules/personnel/yearly-profile-service";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface PersonnelActionState {
  ok: boolean;
  error?: string;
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
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "personnel page action") };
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
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    revalidatePath(`/personnel/${personnelId}`);
    revalidatePath("/");
    const message = actionError(err, "personnel page action");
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
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "personnel page action") };
  }
}

const updateAssignmentFormSchema = z.object({
  assignmentId: z.string().uuid("شناسه ابلاغ نامعتبر است."),
  personnelId: z.string().uuid("پرونده پرسنلی نامعتبر است."),
  orgUnitId: z.string().uuid("واحد سازمانی الزامی است."),
  positionId: z.string().uuid("سمت نامعتبر است.").optional().nullable(),
  roleType: z.enum(ROLE_TYPES),
  teachingDisciplineId: z
    .string()
    .uuid("رشته تدریس نامعتبر است.")
    .optional()
    .nullable(),
  decreeNumber: z.string().max(64).optional().nullable(),
  obligatedHours: z.coerce
    .number()
    .min(0, "ساعات موظف نمی‌تواند منفی باشد.")
    .max(80),
  nonObligatedHours: z.coerce
    .number()
    .min(0, "ساعات غیرموظف نمی‌تواند منفی باشد.")
    .max(80),
  status: z.enum(ASSIGNMENT_STATUSES),
  notes: z.string().max(1000).optional().nullable(),
});

/** Edit an existing assignment row (hours, unit, role, discipline, status, decree). */
export async function updateAssignmentAction(
  _prev: PersonnelActionState,
  formData: FormData
): Promise<PersonnelActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = updateAssignmentFormSchema.safeParse({
    assignmentId: field(formData, "assignmentId"),
    personnelId: field(formData, "personnelId"),
    orgUnitId: field(formData, "orgUnitId"),
    positionId: field(formData, "positionId") || null,
    roleType: field(formData, "roleType") || "teacher",
    teachingDisciplineId: field(formData, "teachingDisciplineId") || null,
    decreeNumber: field(formData, "decreeNumber") || null,
    obligatedHours: field(formData, "obligatedHours") || 0,
    nonObligatedHours: field(formData, "nonObligatedHours") || 0,
    status: field(formData, "status") || "active",
    notes: field(formData, "notes") || null,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await updateAssignment(
      user,
      parsed.data.assignmentId,
      {
        orgUnitId: parsed.data.orgUnitId,
        positionId: parsed.data.positionId,
        roleType: parsed.data.roleType,
        teachingDisciplineId: parsed.data.teachingDisciplineId,
        decreeNumber: parsed.data.decreeNumber,
        obligatedHours: parsed.data.obligatedHours,
        nonObligatedHours: parsed.data.nonObligatedHours,
        status: parsed.data.status,
        notes: parsed.data.notes,
      },
      await requestIp()
    );
    revalidatePath(`/personnel/${parsed.data.personnelId}`);
    revalidatePath(`/org-units/${parsed.data.orgUnitId}`);
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "update assignment action") };
  }
}

/** Archive (soft-delete) a personnel profile if it has no active assignments. */
export async function archivePersonnelAction(
  id: string
): Promise<PersonnelActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }
  if (!id) {
    return { ok: false, error: "شناسه پرونده پرسنلی نامعتبر است." };
  }

  try {
    await softDeletePersonnel(user, id, await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "archive personnel action") };
  }

  revalidatePath("/personnel");
  revalidatePath("/");
  redirect("/personnel");
}
