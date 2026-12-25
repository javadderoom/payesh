"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Button, Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import {
  getCatalogCategoryMeta,
  type CatalogCategoryKey,
} from "@/modules/catalogs/categories";
import { quickAddCatalogItemAction } from "@/app/(portal)/catalog-quick-add-action";

export interface QuickAddCatalogDialogProps {
  category: CatalogCategoryKey | null;
  initialLabel?: string;
  onClose: () => void;
  onCreated: (
    category: CatalogCategoryKey,
    item: { value: string; label: string }
  ) => void;
}

/** Inline popup letting admins add a missing lookup option without leaving the current form. */
export function QuickAddCatalogDialog({
  category,
  initialLabel = "",
  onClose,
  onCreated,
}: QuickAddCatalogDialogProps) {
  const [label, setLabel] = useState(initialLabel);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setLabel(initialLabel);
    setError("");
  }, [category, initialLabel]);

  const meta = category ? getCatalogCategoryMeta(category) : undefined;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category) return;
    const trimmed = label.trim();
    if (!trimmed) {
      setError("عنوان گزینه جدید الزامی است.");
      return;
    }
    setError("");
    startTransition(async () => {
      const res = await quickAddCatalogItemAction({
        category,
        label: trimmed,
      });
      if (res.ok && res.item) {
        toast.success(`«${res.item.label}» به کاتالوگ اضافه شد.`);
        onCreated(category, res.item);
        onClose();
      } else {
        setError(res.error ?? "ثبت گزینه جدید ناموفق بود.");
      }
    });
  }

  return (
    <FormDialog
      open={Boolean(category)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={meta ? `افزودن به ${meta.label}` : "افزودن گزینه جدید"}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <div className="space-y-1">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              عنوان گزینه جدید
            </span>
            <Input
              value={label}
              onValueChange={(next) => {
                setLabel(next);
                if (error) setError("");
              }}
              size="lg"
              aria-invalid={Boolean(error)}
              placeholder="مقدار جدید را وارد کنید"
            />
          </label>
          <FieldError message={error} />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="filled" size="md" loading={pending}>
            افزودن و انتخاب
          </Button>
          <Button
            type="button"
            variant="glass"
            size="md"
            disabled={pending}
            onClick={onClose}
          >
            انصراف
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}
