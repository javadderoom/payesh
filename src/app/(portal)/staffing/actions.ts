"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import type { RoleType } from "@/core/domain-constants";
import { normalizeDigits } from "@/core/normalization";
import {
  createAssignment,
  promoteDraftAssignments,
  softDeleteAssignment,
  transferOrMoveAssignment,
} from "@/modules/personnel/assignment-service";
import { addQualifiedDiscipline } from "@/modules/personnel/personnel-service";
import { upsertPersonnelYearlyProfile } from "@/modules/personnel/yearly-profile-service";
import { actionError } from "../action-utils";
import { requestIp } from "../request-ip";

export interface StaffingActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  assignmentId?: string;
}

function revalidateStaffingViews(personnelId?: string, orgUnitId?: string) {
  revalidatePath("/staffing");
  revalidatePath("/");
  revalidatePath("/reports");
  if (personnelId) revalidatePath(`/personnel/${personnelId}`);
  if (orgUnitId) revalidatePath(`/org-units/${orgUnitId}`);
}

/** Create a new draft or active assignment directly from the `/staffing` match dialog. */
export async function quickAssignAction(input: {
  academicYearId: string;
  personnelId: string;
  orgUnitId: string;
  roleType: RoleType;
  positionId?: string | null;
  teachingDisciplineId: string | null;
  obligatedHours: string | number;
  nonObligatedHours?: string | number;
  status: "draft" | "active";
  decreeNumber?: string | null;
  notes?: string | null;
  addToQualified?: boolean;
}): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const ob = Number(normalizeDigits(String(input.obligatedHours ?? "0")));
  const nob = Number(normalizeDigits(String(input.nonObligatedHours ?? "0")));
  const ip = await requestIp();

  try {
    const created = await createAssignment(
      user,
      {
        academicYearId: input.academicYearId,
        personnelId: input.personnelId,
        orgUnitId: input.orgUnitId,
        roleType: input.roleType,
        positionId: input.positionId || null,
        teachingDisciplineId: input.teachingDisciplineId || null,
        obligatedHours: ob,
        nonObligatedHours: nob,
        status: input.status,
        decreeNumber: input.decreeNumber?.trim() || null,
        notes: input.notes?.trim() || null,
      },
      ip
    );

    if (input.addToQualified && input.teachingDisciplineId) {
      await addQualifiedDiscipline(
        user,
        input.personnelId,
        input.teachingDisciplineId,
        ip
      );
    }

    revalidateStaffingViews(input.personnelId, input.orgUnitId);
    return {
      ok: true,
      assignmentId: created.id,
      message:
        input.status === "draft"
          ? "ابلاغ به‌صورت پیش‌نویس ثبت شد."
          : "ابلاغ رسمی ثبت شد.",
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "quick assign action") };
  }
}

/** Atomically move/transfer obligated hours from an existing source assignment to a target school. */
export async function quickTransferAction(input: {
  sourceAssignmentId: string;
  sourceOrgUnitId: string;
  personnelId: string;
  targetOrgUnitId: string;
  roleType: RoleType;
  positionId?: string | null;
  teachingDisciplineId: string | null;
  obligatedHours: string | number;
  nonObligatedHours?: string | number;
  targetStatus: "draft" | "active";
  decreeNumber?: string | null;
  notes?: string | null;
  addToQualified?: boolean;
}): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const ob = Number(normalizeDigits(String(input.obligatedHours ?? "0")));
  const nob = Number(normalizeDigits(String(input.nonObligatedHours ?? "0")));
  const ip = await requestIp();

  try {
    const result = await transferOrMoveAssignment(
      user,
      {
        sourceAssignmentId: input.sourceAssignmentId,
        targetOrgUnitId: input.targetOrgUnitId,
        roleType: input.roleType,
        positionId: input.positionId || null,
        teachingDisciplineId: input.teachingDisciplineId || null,
        obligatedHours: ob,
        nonObligatedHours: nob,
        targetStatus: input.targetStatus,
        sourceDepletedStatus: "transferred",
        decreeNumber: input.decreeNumber?.trim() || null,
        notes: input.notes?.trim() || null,
      },
      ip
    );

    if (input.addToQualified && input.teachingDisciplineId) {
      await addQualifiedDiscipline(
        user,
        input.personnelId,
        input.teachingDisciplineId,
        ip
      );
    }

    revalidateStaffingViews(input.personnelId, input.targetOrgUnitId);
    revalidatePath(`/org-units/${input.sourceOrgUnitId}`);
    return {
      ok: true,
      assignmentId: result.target.id,
      message:
        input.targetStatus === "draft"
          ? "انتقال به‌صورت پیش‌نویس ثبت شد."
          : "انتقال رسمی انجام شد.",
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "quick transfer action") };
  }
}

/** Promote selected draft assignments to active status (optionally setting decree numbers). */
export async function promoteDraftsAction(
  items: Array<{ id: string; decreeNumber?: string | null }>
): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    const promoted = await promoteDraftAssignments(
      user,
      { items },
      await requestIp()
    );
    for (const row of promoted) {
      revalidatePath(`/personnel/${row.personnelId}`);
      revalidatePath(`/org-units/${row.orgUnitId}`);
    }
    revalidateStaffingViews();
    return {
      ok: true,
      message: `${new Intl.NumberFormat("fa-IR").format(promoted.length)} پیش‌نویس نهایی و رسمی شد.`,
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "promote drafts action") };
  }
}

/** Soft-delete a draft assignment from the `/staffing` drafts tab. */
export async function deleteDraftAction(
  assignmentId: string,
  personnelId?: string,
  orgUnitId?: string
): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await softDeleteAssignment(user, assignmentId, await requestIp());
    revalidateStaffingViews(personnelId, orgUnitId);
    return { ok: true, message: "پیش‌نویس حذف شد." };
  } catch (err) {
    return { ok: false, error: actionError(err, "delete draft action") };
  }
}

/** Add a single teaching discipline to a personnel member's qualified list with one click. */
export async function quickAddQualificationAction(
  personnelId: string,
  disciplineId: string
): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    const res = await addQualifiedDiscipline(
      user,
      personnelId,
      disciplineId,
      await requestIp()
    );
    revalidateStaffingViews(personnelId);
    return {
      ok: true,
      message: res.added
        ? "رشته به صلاحیت‌های معلم اضافه شد."
        : "این رشته از قبل در صلاحیت‌های معلم ثبت شده است.",
    };
  } catch (err) {
    return {
      ok: false,
      error: actionError(err, "quick add qualification action"),
    };
  }
}

/** Quick inline edit of a personnel member's effective yearly obligated hours. */
export async function quickYearlyTargetAction(input: {
  academicYearId: string;
  personnelId: string;
  obligatedHoursTarget: string | number;
  reductionReason?: string | null;
}): Promise<StaffingActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const target = Number(normalizeDigits(String(input.obligatedHoursTarget ?? "")));
  if (!Number.isFinite(target) || target < 0 || target > 60) {
    return { ok: false, error: "سقف موظفی باید عددی بین ۰ تا ۶۰ باشد." };
  }

  try {
    await upsertPersonnelYearlyProfile(
      user,
      {
        academicYearId: input.academicYearId,
        personnelId: input.personnelId,
        obligatedHoursTarget: target,
        reductionReason: input.reductionReason?.trim() || null,
      },
      await requestIp()
    );
    revalidateStaffingViews(input.personnelId);
    return { ok: true, message: "موظفی سالانه به‌روزرسانی شد." };
  } catch (err) {
    return {
      ok: false,
      error: actionError(err, "quick yearly target action"),
    };
  }
}
