"use client";

import { useState, useTransition } from "react";
import { Archive } from "lucide-react";
import { Button } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import { archiveOrgUnitAction } from "../actions";

/** Confirmation popup to archive (soft-delete) an organizational unit. */
export function ArchiveOrgUnitButton({
  orgUnitId,
  name,
}: {
  orgUnitId: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      const res = await archiveOrgUnitAction(orgUnitId);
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
        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
      >
        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
        بایگانی واحد
      </button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="بایگانی واحد سازمانی"
        description={`آیا از بایگانی واحد «${name}» اطمینان دارید؟`}
      >
        <div className="space-y-4">
          <p className="text-xs leading-6 text-slate-600">
            واحد از فهرست فعال حذف می‌شود اما سوابق ابلاغ‌ها و تاریخچه ممیزی آن
            در پایگاه‌داده حفظ خواهد شد.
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
