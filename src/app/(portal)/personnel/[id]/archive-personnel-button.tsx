"use client";

import { useState, useTransition } from "react";
import { Archive } from "lucide-react";
import { Button } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import { archivePersonnelAction } from "./actions";

/** Confirmation popup for archiving (soft-deleting) a personnel profile. */
export function ArchivePersonnelButton({
  personnelId,
  fullName,
}: {
  personnelId: string;
  fullName: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      const res = await archivePersonnelAction(personnelId);
      if (res && !res.ok && res.error) {
        toast.error(res.error);
        setOpen(false);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-full border border-rose-200/80 bg-rose-50/70 px-2.5 py-0.5 font-medium text-rose-700 transition-colors hover:bg-rose-100"
      >
        <Archive className="h-3 w-3" aria-hidden="true" />
        بایگانی پرونده
      </button>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="بایگانی پرونده پرسنلی"
        description={`آیا از بایگانی پرونده «${fullName}» اطمینان دارید؟`}
      >
        <div className="space-y-4">
          <p className="text-xs leading-6 text-slate-600">
            اگر این فرد ابلاغ فعال داشته باشد، ابتدا باید ابلاغ‌ها پایان داده یا
            حذف شوند. سوابق و لاگ ممیزی پس از بایگانی حفظ می‌شوند.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="filled"
              destructive
              loading={pending}
              onClick={handleConfirm}
            >
              تأیید بایگانی
            </Button>
            <Button
              type="button"
              variant="glass"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              انصراف
            </Button>
          </div>
        </div>
      </FormDialog>
    </>
  );
}
