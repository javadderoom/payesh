"use client";

import { useTransition } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { deleteAssignmentAction } from "./actions";

/** Soft-delete one assignment, with a confirm step and unmount-safe toast. */
export function DeleteAssignmentButton({
  assignmentId,
  personnelId,
}: {
  assignmentId: string;
  personnelId: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="glass"
      size="sm"
      destructive
      loading={pending}
      onClick={() => {
        if (!window.confirm("این ابلاغ حذف شود؟")) return;
        const data = new FormData();
        data.set("assignmentId", assignmentId);
        data.set("personnelId", personnelId);
        startTransition(async () => {
          const result = await deleteAssignmentAction({ ok: false }, data);
          if (result.ok) {
            toast.success("ابلاغ حذف شد.");
          } else if (result.error) {
            toast.error(result.error);
          }
        });
      }}
    >
      حذف
    </Button>
  );
}
