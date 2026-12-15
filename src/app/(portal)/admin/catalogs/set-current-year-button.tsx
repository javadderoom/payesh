"use client";

import { useActionState, useEffect } from "react";
import { Button } from "glisse";
import { toast } from "@/components/ui/toast";
import { setCurrentYearAction, type CatalogActionState } from "./actions";

/** Promote one academic year to the system-wide current year. */
export function SetCurrentYearButton({ academicYearId }: { academicYearId: string }) {
  const [state, formAction, pending] = useActionState<
    CatalogActionState,
    FormData
  >(setCurrentYearAction, { ok: false });

  useEffect(() => {
    if (state.ok) {
      toast.success("سال تحصیلی جاری به‌روز شد.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  return (
    <form action={formAction}>
      <input type="hidden" name="academicYearId" value={academicYearId} />
      <Button type="submit" variant="glass" size="sm" loading={pending}>
        تعیین به‌عنوان جاری
      </Button>
    </form>
  );
}
