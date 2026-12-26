"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/core/auth/auth-service";
import { ROLE_TYPES } from "@/core/domain-constants";
import { CATALOG_CATEGORY_KEYS } from "@/modules/catalogs/categories";
import {
  createAcademicYear,
  createCatalogItem,
  createPosition,
  createTeachingDiscipline,
  setCurrentAcademicYear,
  syncCatalogItemsFromExistingRecords,
  updateCatalogItem,
  updatePosition,
  updateTeachingDiscipline,
} from "@/modules/catalogs/service";
import { actionError, field } from "../../action-utils";
import { requestIp } from "../../request-ip";

export interface CatalogActionState {
  ok: boolean;
  error?: string;
  message?: string;
  timestamp?: number;
}

function revalidateCatalogConsumers() {
  revalidatePath("/admin/catalogs", "layout");
  revalidatePath("/");
  revalidatePath("/org-units");
  revalidatePath("/org-units/new");
  revalidatePath("/personnel");
  revalidatePath("/personnel/new");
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
    revalidateCatalogConsumers();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin set current year") };
  }
}

export async function createAcademicYearAction(
  _prev: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await createAcademicYear(
      user,
      {
        code: field(formData, "code"),
        title: field(formData, "title"),
      },
      await requestIp()
    );
    revalidateCatalogConsumers();
    return { ok: true, message: "سال تحصیلی ثبت شد.", timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin create academic year") };
  }
}

export async function savePositionAction(
  _prev: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "id");
  const rawRole = field(formData, "roleType");
  const roleType = ROLE_TYPES.includes(rawRole as (typeof ROLE_TYPES)[number])
    ? (rawRole as (typeof ROLE_TYPES)[number])
    : "other";
  const requiresDiscipline = formData.get("requiresDiscipline") === "on";

  try {
    if (id) {
      await updatePosition(
        user,
        id,
        {
          title: field(formData, "title"),
          roleType,
          defaultObligatedHours: Number(field(formData, "defaultObligatedHours")),
          requiresDiscipline,
        },
        await requestIp()
      );
      revalidateCatalogConsumers();
      return { ok: true, message: "سمت ویرایش شد.", timestamp: Date.now() };
    }

    await createPosition(
      user,
      {
        code: field(formData, "code"),
        title: field(formData, "title"),
        roleType,
        defaultObligatedHours: Number(field(formData, "defaultObligatedHours")),
        requiresDiscipline,
      },
      await requestIp()
    );
    revalidateCatalogConsumers();
    return { ok: true, message: "سمت جدید ثبت شد.", timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin save position") };
  }
}

export async function togglePositionActiveAction(
  id: string,
  isActive: boolean
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await updatePosition(user, id, { isActive }, await requestIp());
    revalidateCatalogConsumers();
    return { ok: true, timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin toggle position") };
  }
}

function parseAliases(raw: string): string[] {
  return raw
    .split(/[,،\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function saveDisciplineAction(
  _prev: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "id");
  const aliases = parseAliases(field(formData, "aliases"));

  try {
    if (id) {
      await updateTeachingDiscipline(
        user,
        id,
        {
          name: field(formData, "name"),
          aliases,
        },
        await requestIp()
      );
      revalidateCatalogConsumers();
      return {
        ok: true,
        message: "رشته تدریس ویرایش شد.",
        timestamp: Date.now(),
      };
    }

    await createTeachingDiscipline(
      user,
      {
        code: field(formData, "code"),
        name: field(formData, "name"),
        aliases,
      },
      await requestIp()
    );
    revalidateCatalogConsumers();
    return {
      ok: true,
      message: "رشته تدریس جدید ثبت شد.",
      timestamp: Date.now(),
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin save discipline") };
  }
}

export async function toggleDisciplineActiveAction(
  id: string,
  isActive: boolean
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await updateTeachingDiscipline(user, id, { isActive }, await requestIp());
    revalidateCatalogConsumers();
    return { ok: true, timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin toggle discipline") };
  }
}

export async function saveCatalogItemAction(
  _prev: CatalogActionState,
  formData: FormData
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  const id = field(formData, "id");
  const rawCategory = field(formData, "category");
  const sortOrder = Number(field(formData, "sortOrder") || 0);

  try {
    if (id) {
      await updateCatalogItem(
        user,
        id,
        {
          label: field(formData, "label"),
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
        },
        await requestIp()
      );
      revalidateCatalogConsumers();
      return {
        ok: true,
        message: "آیتم کاتالوگ ویرایش شد.",
        timestamp: Date.now(),
      };
    }

    if (
      !CATALOG_CATEGORY_KEYS.includes(
        rawCategory as (typeof CATALOG_CATEGORY_KEYS)[number]
      )
    ) {
      return { ok: false, error: "دسته‌بندی کاتالوگ نامعتبر است." };
    }

    const label = field(formData, "label");
    const code = field(formData, "code") || label;

    await createCatalogItem(
      user,
      {
        category: rawCategory as (typeof CATALOG_CATEGORY_KEYS)[number],
        code,
        label,
        sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
      },
      await requestIp()
    );
    revalidateCatalogConsumers();
    return {
      ok: true,
      message: "آیتم جدید در کاتالوگ ثبت شد.",
      timestamp: Date.now(),
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin save catalog item") };
  }
}

export async function toggleCatalogItemActiveAction(
  id: string,
  isActive: boolean
): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    await updateCatalogItem(user, id, { isActive }, await requestIp());
    revalidateCatalogConsumers();
    return { ok: true, timestamp: Date.now() };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin toggle catalog item") };
  }
}

export async function syncCatalogItemsAction(): Promise<CatalogActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }

  try {
    const { insertedCount } = await syncCatalogItemsFromExistingRecords(
      user,
      await requestIp()
    );
    revalidateCatalogConsumers();
    return {
      ok: true,
      message:
        insertedCount > 0
          ? `${insertedCount.toLocaleString("fa-IR")} مقدار جدید از داده‌های موجود افزوده شد.`
          : "همه مقادیر موجود قبلاً در کاتالوگ ثبت شده‌اند.",
      timestamp: Date.now(),
    };
  } catch (err) {
    return { ok: false, error: actionError(err, "admin sync catalog items") };
  }
}
