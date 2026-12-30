"use client";

import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button, Sheet } from "glisse";

const numberFa = new Intl.NumberFormat("fa-IR");

export interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  triggerLabel?: string;
  /** Number of active (non-default) filters shown on the trigger pill. */
  activeCount?: number;
  children: ReactNode;
}

/**
 * Compact filter trigger + glass drawer across all viewports so tables keep
 * 100% horizontal width. The sheet only mounts its content when opened.
 */
export function FilterDrawer({
  open,
  onOpenChange,
  title = "فیلترها",
  triggerLabel = "فیلترها",
  activeCount = 0,
  children,
}: FilterDrawerProps) {
  return (
    <>
      <Button
        type="button"
        variant="glass"
        size="md"
        onClick={() => onOpenChange(true)}
        className="inline-flex items-center gap-1.5"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        <span>{triggerLabel}</span>
        {activeCount > 0 ? (
          <span className="rounded-full bg-sky-700 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
            {numberFa.format(activeCount)}
          </span>
        ) : null}
      </Button>

      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        handle
        closeButton
      >
        <div className="flex flex-col gap-4 p-4 pb-8">{children}</div>
      </Sheet>
    </>
  );
}
