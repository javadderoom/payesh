"use client";

import { useActionState, useEffect } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { deleteAssignmentAction, type PersonnelActionState } from "./actions";

/** Soft-delete one assignment, with a confirm step. */
export function DeleteAssignmentButton({
  assignmentId,
  personnelId,
}: {
  assignmentId: string;
  personnelId: string;
}) {
  const [state, formAction, pending] = useActionState<
    PersonnelActionState,
    FormData
  >(deleteAssignmentAction, { ok: false });

  useEffect(() => {
    if (state.ok) {
      toast.success("ابلاغ حذف شد.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("این ابلاغ حذف شود؟")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="personnelId" value={personnelId} />
      <Button
        type="submit"
        variant="glass"
        size="sm"
        destructive
        loading={pending}
      >
        حذف
      </Button>
    </form>
  );
}
