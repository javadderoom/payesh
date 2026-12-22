"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  createOrgUnit,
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
  const value = field(formData, key);
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function optionalNullableInt(formData: FormData, key: string): number | null {
  const value = field(formData, key);
  if (!value) return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function orgUnitPayload(formData: FormData) {
  const rawType = field(formData, "unitType");
  const unitType: "school" | "admin_unit" =
    rawType === "admin_unit" ? "admin_unit" : "school";
  const rawCode = field(formData, "unitCode");
  const isActive = field(formData, "isActive") !== "false";

  return {
    unitCode: rawCode.length > 0 ? rawCode : undefined,
    parentUnitCode: optionalText(formData, "parentUnitCode"),
    name: field(formData, "name"),
    unitType,
    unitSubtype: optionalText(formData, "unitSubtype"),
    province: optionalText(formData, "province"),
    district: optionalText(formData, "district"),
    educationLevel: optionalText(formData, "educationLevel"),
    modality: optionalText(formData, "modality"),
    genderType: optionalText(formData, "genderType"),
    shiftType: optionalText(formData, "shiftType"),
    subShiftType: optionalText(formData, "subShiftType"),
    locationType: optionalText(formData, "locationType"),
    annexStatus: optionalText(formData, "annexStatus"),
    governanceType: optionalText(formData, "governanceType"),
    schoolGrade: optionalNullableInt(formData, "schoolGrade"),
    complexType: optionalText(formData, "complexType"),
    activityStatus: optionalText(formData, "activityStatus"),
    isActive,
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
    const created = await createOrgUnit(
      user,
      orgUnitPayload(formData),
      await requestIp()
    );
    createdId = created.id;
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit create action") };
  }

  revalidatePath("/org-units");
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
    await updateOrgUnit(user, id, orgUnitPayload(formData), await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit update action") };
  }

  revalidatePath("/org-units");
  revalidatePath(`/org-units/${id}`);
  redirect(`/org-units/${id}`);
}

/** Soft-delete an organizational unit and redirect back to the list page. */
export async function deleteOrgUnitAction(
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
    await softDeleteOrgUnit(user, id, await requestIp());
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit delete action") };
  }

  revalidatePath("/org-units");
  redirect("/org-units");
}
