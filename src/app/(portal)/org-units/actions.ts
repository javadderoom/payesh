"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/auth-service";
import { normalizeDigits } from "@/core/normalization";
import {
  createOrgUnit,
  restoreOrgUnit,
  softDeleteOrgUnit,
  updateOrgUnit,
} from "@/modules/org-units/service";
import { actionError, field } from "../action-utils";
import { requestIp } from "../request-ip";

export interface OrgUnitFormState {
  ok: boolean;
  error?: string;
}

function optionalText(formData: FormData, key: string): string | null {
  const value = field(formData, key);
  return value.length > 0 ? value : null;
}

function optionalInt(formData: FormData, key: string): number | undefined {
  const value = normalizeDigits(field(formData, key)).trim();
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function optionalNullableInt(formData: FormData, key: string): number | null {
  const value = normalizeDigits(field(formData, key)).trim();
  if (!value) return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function orgUnitPayload(formData: FormData, isUpdate = false) {
  const rawType = field(formData, "unitType");
  const unitType: "school" | "admin_unit" | undefined =
    isUpdate && !formData.has("unitType")
      ? undefined
      : rawType === "admin_unit"
        ? "admin_unit"
        : "school";
  const rawCode = field(formData, "unitCode");
  const isActive =
    isUpdate && !formData.has("isActive")
      ? undefined
      : field(formData, "isActive") !== "false";

  return {
    unitCode: rawCode.length > 0 ? rawCode : undefined,
    parentUnitCode: optionalText(formData, "parentUnitCode"),
    parentSchoolId: formData.has("parentSchoolId")
      ? optionalText(formData, "parentSchoolId")
      : undefined,
    name: field(formData, "name"),
    unitType,
    unitSubtype: optionalText(formData, "unitSubtype"),
    province: optionalText(formData, "province"),
    district: optionalText(formData, "district"),
    educationLevel: optionalText(formData, "educationLevel"),
    modality: optionalText(formData, "modality"),
    subModality: formData.has("subModality")
      ? optionalText(formData, "subModality")
      : undefined,
    genderType: optionalText(formData, "genderType"),
    shiftType: optionalText(formData, "shiftType"),
    subShiftType: optionalText(formData, "subShiftType"),
    locationType: optionalText(formData, "locationType"),
    annexStatus: optionalText(formData, "annexStatus"),
    governanceType: optionalText(formData, "governanceType"),
    schoolGrade: optionalNullableInt(formData, "schoolGrade"),
    complexType: optionalText(formData, "complexType"),
    // Only touch activityStatus when the form explicitly submitted it,
    // preventing silent wiping on edits that omit the field.
    activityStatus: formData.has("activityStatus")
      ? optionalText(formData, "activityStatus")
      : undefined,
    isActive,
    isPoolUnit: formData.has("isPoolUnit")
      ? (() => {
          const val = field(formData, "isPoolUnit");
          if (val === "true") return true;
          if (val === "false") return false;
          return null;
        })()
      : undefined,
    postalCode: optionalText(formData, "postalCode"),
    phone: optionalText(formData, "phone"),
    address: optionalText(formData, "address"),
    studentCountTotal: optionalInt(formData, "studentCountTotal"),
    studentCount: optionalInt(formData, "studentCount"),
    dormStudentCount: optionalInt(formData, "dormStudentCount"),
    inclusiveStudentCount: optionalInt(formData, "inclusiveStudentCount"),
    labCount: optionalInt(formData, "labCount"),
    workshopCount: optionalInt(formData, "workshopCount"),
    siteComputerCount: optionalInt(formData, "siteComputerCount"),
    kitchenCount: optionalInt(formData, "kitchenCount"),
    diningHallCount: optionalInt(formData, "diningHallCount"),
    janitorRoomCount: optionalInt(formData, "janitorRoomCount"),
    classroomCount: optionalInt(formData, "classroomCount"),
    computerRoomCount: optionalInt(formData, "computerRoomCount"),
    isShahed: formData.has("isShahedMarker")
      ? formData.get("isShahed") === "on" || formData.get("isShahed") === "true"
      : undefined,
    isQuranic: formData.has("isQuranicMarker")
      ? formData.get("isQuranic") === "on" || formData.get("isQuranic") === "true"
      : undefined,
  };
}

/** Create a new organizational unit and redirect to its detail page. */
export async function createOrgUnitAction(
  _prev: OrgUnitFormState,
  formData: FormData
): Promise<OrgUnitFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  let createdId: string;
  try {
    const payload = orgUnitPayload(formData);
    const created = await createOrgUnit(
      user,
      { ...payload, unitType: payload.unitType ?? "school" },
      await requestIp()
    );
    createdId = created.id;
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit create action") };
  }

  revalidatePath("/org-units");
  revalidatePath("/");
  if (field(formData, "intent") === "save_and_new") {
    redirect("/org-units/new");
  }
  redirect(`/org-units/${createdId}`);
}

/** Update an existing organizational unit and redirect back to its detail page. */
export async function updateOrgUnitAction(
  _prev: OrgUnitFormState,
  formData: FormData
): Promise<OrgUnitFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "id");
  if (!id) {
    return { ok: false, error: "شناسه واحد سازمانی نامعتبر است." };
  }

  try {
    await updateOrgUnit(user, id, orgUnitPayload(formData, true), await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit update action") };
  }

  revalidatePath("/org-units");
  revalidatePath(`/org-units/${id}`);
  revalidatePath("/");
  redirect(`/org-units/${id}`);
}

/** Archive (soft-delete) an organizational unit and redirect to the list. */
export async function archiveOrgUnitAction(
  id: string
): Promise<OrgUnitFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }
  if (!id) {
    return { ok: false, error: "شناسه واحد سازمانی نامعتبر است." };
  }

  try {
    await softDeleteOrgUnit(user, id, await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit archive action") };
  }

  revalidatePath("/org-units");
  revalidatePath("/");
  redirect("/org-units");
}

/** Restore an archived (soft-deleted) organizational unit. */
export async function restoreOrgUnitAction(
  id: string
): Promise<OrgUnitFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }
  if (!id) {
    return { ok: false, error: "شناسه واحد سازمانی نامعتبر است." };
  }

  try {
    await restoreOrgUnit(user, id, await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit restore action") };
  }

  revalidatePath("/org-units");
  revalidatePath(`/org-units/${id}`);
  revalidatePath("/");
  return { ok: true };
}
