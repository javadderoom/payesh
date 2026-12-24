"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import type { DatasetKey } from "@/modules/reporting/datasets";
import {
  executeReport,
  type ReportQuerySpec,
  type ReportResult,
} from "@/modules/reporting/query-engine";
import {
  deleteSavedReport,
  saveReportTemplate,
} from "@/modules/reporting/saved-reports";
import { actionError } from "../action-utils";
import { requestIp } from "../request-ip";

export async function runReportAction(spec: ReportQuerySpec): Promise<{
  ok: boolean;
  result?: ReportResult;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    const result = await executeReport(user, spec, await requestIp());
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: actionError(err, "run report action") };
  }
}

export async function saveReportAction(input: {
  id?: string;
  title: string;
  description?: string;
  datasetKey: DatasetKey;
  querySpec: Record<string, unknown>;
  isShared?: boolean;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    const saved = await saveReportTemplate(
      user,
      {
        id: input.id,
        title: input.title,
        description: input.description ?? null,
        datasetKey: input.datasetKey,
        querySpec: input.querySpec,
        isShared: input.isShared ?? false,
      },
      await requestIp()
    );
    revalidatePath("/reports");
    return { ok: true, id: saved.id };
  } catch (err) {
    return { ok: false, error: actionError(err, "save report action") };
  }
}

export async function deleteSavedReportAction(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await deleteSavedReport(user, id, await requestIp());
    revalidatePath("/reports");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "delete saved report action") };
  }
}
