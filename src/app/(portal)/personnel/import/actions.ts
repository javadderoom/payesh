"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  importPersonnelFromCsv,
  previewPersonnelImport,
  type PersonnelImportOutcome,
  type PersonnelImportPreview,
} from "@/modules/ingestion/personnel-import-service";
import {
  assertImportFileSize,
  hasImportExtension,
  spreadsheetToCsv,
} from "@/modules/ingestion/spreadsheet";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface PersonnelImportActionState {
  ok: boolean;
  error?: string;
  preview?: PersonnelImportPreview;
  outcome?: PersonnelImportOutcome;
}

function correctionsFrom(formData: FormData): Record<string, string> {
  const corrections: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("correction_") || typeof value !== "string") continue;
    const code = value.trim();
    if (code) corrections[key.slice("correction_".length)] = code;
  }
  return corrections;
}

async function readFile(
  formData: FormData
): Promise<{ csv: string; filename: string } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "فایلی انتخاب نشده است." };
  }
  if (!hasImportExtension(file.name)) {
    return { error: "فقط فایل CSV، XLS یا XLSX پشتیبانی می‌شود." };
  }
  try {
    assertImportFileSize(file.size);
    const csv = spreadsheetToCsv(
      Buffer.from(await file.arrayBuffer()),
      file.name
    );
    return { csv, filename: file.name };
  } catch (err) {
    return { error: actionError(err, "personnel import file") };
  }
}

const EXPIRED_SESSION = "نشست شما منقضی شده است؛ دوباره وارد شوید.";

/** Read the uploaded file and report what an import would do, without writing. */
export async function previewPersonnelImportAction(
  _prev: PersonnelImportActionState,
  formData: FormData
): Promise<PersonnelImportActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: EXPIRED_SESSION };

  const file = await readFile(formData);
  if ("error" in file) return { ok: false, error: file.error };

  try {
    const preview = await previewPersonnelImport(user, {
      filename: file.filename,
      csv: file.csv,
      corrections: correctionsFrom(formData),
    });
    return { ok: true, preview };
  } catch (err) {
    return { ok: false, error: actionError(err, "preview personnel import") };
  }
}

/** Merge the uploaded file into personnel and record the run. */
export async function importPersonnelAction(
  _prev: PersonnelImportActionState,
  formData: FormData
): Promise<PersonnelImportActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: EXPIRED_SESSION };

  const file = await readFile(formData);
  if ("error" in file) return { ok: false, error: file.error };

  try {
    const outcome = await importPersonnelFromCsv(
      user,
      {
        filename: file.filename,
        csv: file.csv,
        corrections: correctionsFrom(formData),
      },
      await requestIp()
    );
    revalidatePath("/personnel");
    revalidatePath("/");
    return { ok: true, outcome };
  } catch (err) {
    return { ok: false, error: actionError(err, "import personnel") };
  }
}

/**
 * One form, two steps: the pressed button names the step, so both buttons
 * submit the same form (with its file) and React needs no per-button action.
 */
export async function personnelImportAction(
  prev: PersonnelImportActionState,
  formData: FormData
): Promise<PersonnelImportActionState> {
  return field(formData, "step") === "import"
    ? importPersonnelAction(prev, formData)
    : previewPersonnelImportAction(prev, formData);
}
