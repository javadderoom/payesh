"use client";

import { useActionState, useEffect } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { deleteNeedAction, type NeedActionState } from "./actions";

/** Destructive action for one staffing need, with a confirm step. */
export function DeleteNeedButton({
  needId,
  orgUnitId,
}: {
  needId: string;
  orgUnitId: string;
}) {
  const [state, formAction, pending] = useActionState<NeedActionState, FormData>(
    deleteNeedAction,
    { ok: false }
  );

  useEffect(() => {
    if (state.ok) {
      toast.success("نیاز ساعتی حذف شد.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("این نیاز ساعتی حذف شود؟")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="needId" value={needId} />
      <input type="hidden" name="orgUnitId" value={orgUnitId} />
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
