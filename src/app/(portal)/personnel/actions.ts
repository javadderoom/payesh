"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/auth-service";
import { parseJalaliDate } from "@/core/jalali";
import { ROLE_TYPES } from "@/core/domain-constants";
import { normalizeDigits } from "@/core/normalization";
import {
  createPersonnel,
  updatePersonnel,
} from "@/modules/personnel/personnel-service";
import { actionError, field } from "../action-utils";
import { requestIp } from "../request-ip";

export interface PersonnelFormState {
  ok: boolean;
  error?: string;
}

function optionalText(formData: FormData, key: string): string | null {
  const value = field(formData, key);
  return value.length > 0 ? value : null;
}

function optionalNumber(formData: FormData, key: string): number | null {
  const value = normalizeDigits(field(formData, key)).trim();
  if (!value) return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Shared payload for both create and edit; empty optional fields clear a value. */
function personnelPayload(formData: FormData) {
  return {
    nationalCode: field(formData, "nationalCode"),
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
    personnelCode: optionalText(formData, "personnelCode"),
    fatherName: optionalText(formData, "fatherName"),
    gender: optionalText(formData, "gender"),
    staffCategory:
      (field(formData, "staffCategory") as "school_staff" | "admin_staff" | "both") ||
      undefined,
    employmentType: optionalText(formData, "employmentType"),
    employmentStatus: field(formData, "employmentStatus") || undefined,
    currentStatus: optionalText(formData, "currentStatus"),
    employmentState: optionalText(formData, "employmentState"),
    payrollStatus: optionalText(formData, "payrollStatus"),
    mobile: optionalText(formData, "mobile"),
    phone: optionalText(formData, "phone"),
    email: optionalText(formData, "email"),
    postalCode: optionalText(formData, "postalCode"),
    address: optionalText(formData, "address"),
    destinationOrgUnit: optionalText(formData, "destinationOrgUnit"),
    serviceYears: optionalNumber(formData, "serviceYears"),
    serviceMonths: optionalNumber(formData, "serviceMonths"),
    serviceDays: optionalNumber(formData, "serviceDays"),
    degree: optionalText(formData, "degree"),
    studyField: optionalText(formData, "studyField"),
    occupationalCategory: optionalText(formData, "occupationalCategory"),
    primaryJobFamily: optionalText(formData, "primaryJobFamily"),
    currentJobFamily: optionalText(formData, "currentJobFamily"),
    teachingJobFamily: optionalText(formData, "teachingJobFamily"),
    primaryPostTitle: optionalText(formData, "primaryPostTitle"),
    educationalPostTitle: optionalText(formData, "educationalPostTitle"),
    primaryPositionId: optionalText(formData, "primaryPositionId"),
    primaryDisciplineId: optionalText(formData, "primaryDisciplineId"),
    currentDisciplineId: optionalText(formData, "currentDisciplineId"),
    defaultObligatedHours: optionalNumber(formData, "defaultObligatedHours"),
    qualifiedRoles: formData
      .getAll("qualifiedRoles")
      .filter(
        (v): v is (typeof ROLE_TYPES)[number] =>
          typeof v === "string" &&
          ROLE_TYPES.includes(v as (typeof ROLE_TYPES)[number])
      ),
    qualifiedDisciplineIds: formData
      .getAll("qualifiedDisciplineIds")
      .filter((v): v is string => typeof v === "string" && v.length > 0),
  };
}

function jalaliDateFrom(formData: FormData, key: string): Date | null | "invalid" {
  const raw = field(formData, key);
  if (!raw) return null;
  try {
    return parseJalaliDate(raw);
  } catch {
    return "invalid";
  }
}

/** Register a new personnel profile from the entry form. */
export async function createPersonnelAction(
  _prev: PersonnelFormState,
  formData: FormData
): Promise<PersonnelFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const birthDate = jalaliDateFrom(formData, "birthDate");
  if (birthDate === "invalid") {
    return { ok: false, error: "تاریخ تولد شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }
  const hireDate = jalaliDateFrom(formData, "hireDate");
  if (hireDate === "invalid") {
    return { ok: false, error: "تاریخ استخدام شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }
  const retirementDate = jalaliDateFrom(formData, "retirementDate");
  if (retirementDate === "invalid") {
    return { ok: false, error: "تاریخ بازنشستگی شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }

  let created: Awaited<ReturnType<typeof createPersonnel>>;
  try {
    created = await createPersonnel(
      user,
      { ...personnelPayload(formData), birthDate, hireDate, retirementDate },
      await requestIp()
    );
  } catch (err) {
    return { ok: false, error: actionError(err, "create personnel action") };
  }

  revalidatePath("/personnel");
  revalidatePath("/");
  if (field(formData, "intent") === "save_and_new") {
    redirect("/personnel/new");
  }
  redirect(`/personnel/${created.id}`);
}

/** Save the master fields of an existing profile from the edit form. */
export async function updatePersonnelAction(
  _prev: PersonnelFormState,
  formData: FormData
): Promise<PersonnelFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "personnelId");
  if (!id) {
    return { ok: false, error: "پرونده پرسنلی نامعتبر است." };
  }

  const birthDate = jalaliDateFrom(formData, "birthDate");
  if (birthDate === "invalid") {
    return { ok: false, error: "تاریخ تولد شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }
  const hireDate = jalaliDateFrom(formData, "hireDate");
  if (hireDate === "invalid") {
    return { ok: false, error: "تاریخ استخدام شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }
  const retirementDate = jalaliDateFrom(formData, "retirementDate");
  if (retirementDate === "invalid") {
    return { ok: false, error: "تاریخ بازنشستگی شمسی معتبر نیست؛ نمونه درست: 1405/01/01" };
  }

  try {
    await updatePersonnel(
      user,
      id,
      { ...personnelPayload(formData), birthDate, hireDate, retirementDate },
      await requestIp()
    );
  } catch (err) {
    return { ok: false, error: actionError(err, "update personnel action") };
  }

  revalidatePath("/personnel");
  revalidatePath(`/personnel/${id}`);
  revalidatePath("/");
  redirect(`/personnel/${id}`);
}
