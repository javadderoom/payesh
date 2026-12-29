"use client";

import { useState, useTransition } from "react";
import { Button } from "glisse";
import { FormDialog } from "@/components/ui/form-dialog";
import { toast } from "@/components/ui/toast";
import { deleteAssignmentAction } from "./actions";

/** Soft-delete one assignment, with an in-app confirmation dialog and unmount-safe toast. */
export function DeleteAssignmentButton({
  assignmentId,
  personnelId,
}: {
  assignmentId: string;
  personnelId: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    const data = new FormData();
    data.set("assignmentId", assignmentId);
    data.set("personnelId", personnelId);
    startTransition(async () => {
      const result = await deleteAssignmentAction({ ok: false }, data);
      if (result.ok) {
        toast.success("ابلاغ حذف شد.");
        setOpen(false);
      } else if (result.error) {
        toast.error(result.error);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="glass"
        size="sm"
        destructive
        loading={pending}
        onClick={() => setOpen(true)}
      >
        حذف
      </Button>
      <FormDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) setOpen(next);
        }}
        title="حذف ابلاغ"
        description="آیا از حذف این ابلاغ اطمینان دارید؟"
      >
        <div className="space-y-4">
          <p className="text-xs leading-6 text-slate-600">
            این ابلاغ از پرونده فعال حذف می‌شود، اما سوابق ممیزی آن در
            پایگاه‌داده حفظ خواهد شد.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="filled"
              destructive
              loading={pending}
              onClick={handleConfirm}
            >
              تأیید حذف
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
