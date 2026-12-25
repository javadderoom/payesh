"use client";

import { useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { restoreOrgUnitAction } from "./actions";

/** One-click restore button for archived (soft-deleted) org units. */
export function RestoreOrgUnitButton({ orgUnitId }: { orgUnitId: string }) {
  const [pending, startTransition] = useTransition();

  function handleRestore() {
    startTransition(async () => {
      const res = await restoreOrgUnitAction(orgUnitId);
      if (res.ok) {
        toast.success("واحد سازمانی بازیابی شد.");
      } else if (res.error) {
        toast.error(res.error);
      }
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={handleRestore}
      className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 disabled:opacity-50"
    >
      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      بازیابی
    </button>
  );
}
