"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/core/auth/auth-service";
import {
  CATALOG_CATEGORY_KEYS,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import { createCatalogItem } from "@/modules/catalogs/service";
import { actionError } from "./action-utils";
import { requestIp } from "./request-ip";

export interface QuickAddCatalogResult {
  ok: boolean;
  item?: { value: string; label: string };
  error?: string;
}

/** Add a new lookup item straight from an org-unit or personnel form without losing edits. */
export async function quickAddCatalogItemAction(input: {
  category: CatalogCategoryKey;
  label: string;
}): Promise<QuickAddCatalogResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  }
  if (!CATALOG_CATEGORY_KEYS.includes(input.category)) {
    return { ok: false, error: "دسته‌بندی کاتالوگ نامعتبر است." };
  }
  const cleanLabel = input.label.trim();
  if (!cleanLabel) {
    return { ok: false, error: "عنوان گزینه جدید الزامی است." };
  }

  try {
    const created = await createCatalogItem(
      user,
      {
        category: input.category,
        code: cleanLabel,
        label: cleanLabel,
        sortOrder: 50,
      },
      await requestIp()
    );
    revalidatePath("/admin/catalogs");
    return { ok: true, item: { value: created.code, label: created.label } };
  } catch (err) {
    return { ok: false, error: actionError(err, "quick add catalog item") };
  }
}
