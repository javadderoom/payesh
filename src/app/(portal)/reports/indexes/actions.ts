"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import { requestIp } from "../../request-ip";
import type { RoleType } from "@/core/domain-constants";
import type { HrIndexQuotaScope, HrIndexUnit } from "@/modules/hr-indexes/shared";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  hasHrIndexFileExtension,
  HR_INDEX_FILE_MAX_BYTES,
  parseHrIndexUpload,
} from "@/modules/hr-indexes/parser";
import {
  deleteHrIndex,
  importHrIndexes,
  updateHrIndex,
  upsertHrIndex,
} from "@/modules/hr-indexes/service";

export interface HrIndexActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

async function getIp(): Promise<string> {
  return requestIp();
}

function toErrorMessage(err: unknown): string {
  if (
    err instanceof UnauthorizedError ||
    err instanceof ForbiddenError ||
    err instanceof ValidationError ||
    err instanceof NotFoundError
  ) {
    return err.message;
  }
  console.error("hr-indexes action error:", err);
  return "خطای داخلی رخ داد؛ لطفاً دوباره تلاش کنید.";
}

function revalidateIndexPages() {
  revalidatePath("/reports/indexes");
  revalidatePath("/reports/analysis");
}

export async function saveHrIndexAction(input: {
  id?: string;
  academicYearId: string;
  rowNumber?: string | number | null;
  districtCode?: string | null;
  districtName?: string | null;
  title: string;
  unit?: HrIndexUnit;
  allocatedValue: string | number;
  usedValue: string | number;
  changeRequestValue: string | number;
  linkedPositionIds?: string[];
  linkedRoleTypes?: RoleType[];
  effectiveRatio?: string | number;
  quotaScope?: HrIndexQuotaScope;
  notes?: string | null;
}): Promise<HrIndexActionResult> {
  try {
    const user = await getCurrentUser();
    const ip = await getIp();

    if (input.id) {
      await updateHrIndex(
        user,
        input.id,
        {
          rowNumber: input.rowNumber ?? null,
          districtCode: input.districtCode ?? null,
          districtName: input.districtName ?? null,
          title: input.title,
          unit: input.unit,
          allocatedValue: input.allocatedValue,
          usedValue: input.usedValue,
          changeRequestValue: input.changeRequestValue,
          linkedPositionIds: input.linkedPositionIds,
          linkedRoleTypes: input.linkedRoleTypes,
          effectiveRatio: input.effectiveRatio,
          quotaScope: input.quotaScope,
          notes: input.notes ?? null,
        },
        ip
      );
      revalidateIndexPages();
      return { ok: true, message: "شاخص ویرایش شد." };
    }

    await upsertHrIndex(
      user,
      {
        academicYearId: input.academicYearId,
        rowNumber: input.rowNumber ?? null,
        districtCode: input.districtCode ?? null,
        districtName: input.districtName ?? null,
        title: input.title,
        unit: input.unit,
        allocatedValue: input.allocatedValue,
        usedValue: input.usedValue,
        changeRequestValue: input.changeRequestValue,
        linkedPositionIds: input.linkedPositionIds,
        linkedRoleTypes: input.linkedRoleTypes,
        effectiveRatio: input.effectiveRatio,
        quotaScope: input.quotaScope,
        notes: input.notes ?? null,
      },
      ip
    );
    revalidateIndexPages();
    return { ok: true, message: "شاخص ثبت شد." };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function deleteHrIndexAction(
  id: string
): Promise<HrIndexActionResult> {
  try {
    const user = await getCurrentUser();
    const ip = await getIp();
    await deleteHrIndex(user, id, ip);
    revalidateIndexPages();
    return { ok: true, message: "ردیف شاخص حذف شد." };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function importHrIndexesAction(
  formData: FormData
): Promise<HrIndexActionResult> {
  try {
    const user = await getCurrentUser();
    const ip = await getIp();
    const academicYearId = String(formData.get("academicYearId") ?? "").trim();
    const file = formData.get("file");

    if (!academicYearId) {
      return { ok: false, error: "سال تحصیلی انتخاب نشده است." };
    }
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "فایل شاخص انتخاب نشده یا خالی است." };
    }
    if (file.size > HR_INDEX_FILE_MAX_BYTES) {
      return { ok: false, error: "حجم فایل بیشتر از ۵ مگابایت است." };
    }
    if (!hasHrIndexFileExtension(file.name)) {
      return {
        ok: false,
        error: "فرمت فایل مجاز نیست. فقط JSON، XLSX، XLS یا CSV پشتیبانی می‌شود.",
      };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = parseHrIndexUpload(buffer, file.name);
    const result = await importHrIndexes(
      user,
      {
        academicYearId,
        rows: parsed.rows,
        sourceMeta: {
          sourceType: "excel_upload",
          manualOverrides: [],
        },
      },
      ip
    );

    revalidateIndexPages();
    return {
      ok: true,
      message: `${result.total.toLocaleString("fa-IR")} ردیف پردازش شد (${result.inserted.toLocaleString("fa-IR")} جدید، ${result.updated.toLocaleString("fa-IR")} به‌روزرسانی).`,
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
