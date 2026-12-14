"use client";

import type { ReactNode } from "react";
import { Button, Sheet } from "glisse";

export interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  triggerLabel?: string;
  children: ReactNode;
}

/**
 * Filters as a slide-up glass sheet on phones/tablets and as a static panel
 * from `lg` up. The sheet only mounts its content when opened.
 */
export function FilterDrawer({
  open,
  onOpenChange,
  title = "فیلترها",
  triggerLabel = "فیلترها",
  children,
}: FilterDrawerProps) {
  return (
    <>
      <aside className="hidden rounded-2xl border border-slate-200 bg-white p-4 lg:block">
        {children}
      </aside>

      <div className="lg:hidden">
        <Button variant="glass" size="lg" onClick={() => onOpenChange(true)}>
          {triggerLabel}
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
      </div>
    </>
  );
}
