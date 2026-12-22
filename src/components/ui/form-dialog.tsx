"use client";

import type { ReactNode } from "react";
import { Dialog } from "glisse";

export interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/** Shared glass popup for secondary creation/editing forms so tables keep full width. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: FormDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      className="w-[min(calc(100vw-2rem),36rem)]"
    >
      <div className="mt-3">{children}</div>
    </Dialog>
  );
}
