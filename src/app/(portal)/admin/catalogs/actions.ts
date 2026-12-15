"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/core/auth/auth-service";
import { setCurrentAcademicYear } from "@/modules/catalogs/service";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface CatalogActionState {
  ok: boolean;
  error?: string;
}

const setCurrentYearSchema = z.object({
  academicYearId: z.string().uuid("سال تحصیلی نامعتبر است."),
});

/** Make one academic year the current one for the whole system. */
export async function setCurrentYearAction(
  _prev: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const parsed = setCurrentYearSchema.safeParse({
    academicYearId: field(formData, "academicYearId"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.",
    };
  }

  try {
    await setCurrentAcademicYear(
      user,
      parsed.data.academicYearId,
      await requestIp()
    );
    revalidatePath("/admin/catalogs");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin set current year") };
  }
}
