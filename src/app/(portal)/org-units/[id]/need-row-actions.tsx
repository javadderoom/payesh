"use client";

import { useTransition } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { deleteNeedAction } from "./actions";

/** Destructive action for one staffing need, with a confirm step and unmount-safe toast. */
export function DeleteNeedButton({
  needId,
  orgUnitId,
}: {
  needId: string;
  orgUnitId: string;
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
        if (!window.confirm("این نیاز ساعتی حذف شود؟")) return;
        const data = new FormData();
        data.set("needId", needId);
        data.set("orgUnitId", orgUnitId);
        startTransition(async () => {
          const result = await deleteNeedAction({ ok: false }, data);
          if (result.ok) {
            toast.success("نیاز ساعتی حذف شد.");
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
