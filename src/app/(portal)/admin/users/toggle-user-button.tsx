"use client";

import { useActionState, useEffect, useRef } from "react";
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
  const handledStateRef = useRef<AdminUsersActionState | null>(null);

  useEffect(() => {
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
    if (state.ok && state.timestamp) {
      toast.success(state.message ?? "وضعیت کاربر به‌روز شد.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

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
