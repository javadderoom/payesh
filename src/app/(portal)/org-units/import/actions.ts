"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  importOrgUnitsFromJson,
  previewOrgUnitImport,
  type OrgUnitImportOutcome,
  type OrgUnitImportPreview,
  type OrgUnitImportScope,
} from "@/modules/ingestion/org-unit-import-service";
import { assertImportFileSize } from "@/modules/ingestion/spreadsheet";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface OrgUnitImportActionState {
  ok: boolean;
  error?: string;
  preview?: OrgUnitImportPreview;
  outcome?: OrgUnitImportOutcome;
}

const EXPIRED_SESSION = "نشست شما منقضی شده است؛ دوباره وارد شوید.";

async function readJsonFile(
  formData: FormData
): Promise<{ payload: unknown; filename: string } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "فایلی انتخاب نشده است." };
  }
  if (!file.name.toLowerCase().endsWith(".json")) {
    return { error: "فقط فایل JSON (خروجی سامانه وزارتی) پشتیبانی می‌شود." };
  }
  try {
    assertImportFileSize(file.size);
    const text = await file.text();
    const payload = JSON.parse(text) as unknown;
    return { payload, filename: file.name };
  } catch (err) {
    if (err instanceof SyntaxError) {
      return { error: "محتوای فایل JSON نامعتبر است." };
    }
    return { error: actionError(err, "org unit import file") };
  }
}

function importOptions(formData: FormData) {
  const scope: OrgUnitImportScope =
    field(formData, "scope") === "active_only" ? "active_only" : "all";
  const academicYearId = field(formData, "academicYearId") || undefined;
  const skipZeroHours = formData.get("skipZeroHours") !== "false";
  const includeAssignments = formData.get("includeAssignments") !== "false";
  return { scope, academicYearId, skipZeroHours, includeAssignments };
}

/** One form, two steps: preview without writing, or commit on confirm. */
export async function orgUnitImportAction(
  _prev: OrgUnitImportActionState,
  formData: FormData
): Promise<OrgUnitImportActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: EXPIRED_SESSION };

  const parsed = await readJsonFile(formData);
  if ("error" in parsed) return { ok: false, error: parsed.error };

  const opts = importOptions(formData);
  const step = field(formData, "step");

  try {
    if (step === "import") {
      const outcome = await importOrgUnitsFromJson(
        user,
        { filename: parsed.filename, payload: parsed.payload, ...opts },
        await requestIp()
      );
      revalidatePath("/org-units");
      revalidatePath("/");
      return { ok: true, outcome };
    }
    const preview = await previewOrgUnitImport(user, {
      filename: parsed.filename,
      payload: parsed.payload,
      ...opts,
    });
    return { ok: true, preview };
  } catch (err) {
    return { ok: false, error: actionError(err, "org unit import") };
  }
}
