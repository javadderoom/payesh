"use client";

import { useActionState, useEffect } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { toggleUserActiveAction, type AdminUsersActionState } from "./actions";

/** Flip one account between active and inactive. */
export function ToggleUserButton({
  userId,
  isActive,
}: {
  userId: string;
  isActive: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    AdminUsersActionState,
    FormData
  >(toggleUserActiveAction, { ok: false });

  useEffect(() => {
    if (state.ok) {
      toast.success(isActive ? "کاربر غیرفعال شد." : "کاربر فعال شد.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, isActive]);

  return (
    <form action={formAction}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="isActive" value={String(isActive)} />
      <Button
        type="submit"
        variant="glass"
        size="sm"
        destructive={isActive}
        loading={pending}
      >
        {isActive ? "غیرفعال" : "فعال‌سازی"}
      </Button>
    </form>
  );
}
