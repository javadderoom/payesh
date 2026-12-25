"use client";

import type { CSSProperties, ReactNode } from "react";
import { Dialog } from "glisse";

export interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "md" | "lg" | "xl";
  children: ReactNode;
}

const DIALOG_WIDTHS: Record<"md" | "lg" | "xl", string> = {
  md: "36rem",
  lg: "52rem",
  xl: "64rem",
};

/** Shared glass popup for secondary creation/editing forms so tables keep full width. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
}: FormDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      style={
        {
          "--lg-dialog-width": DIALOG_WIDTHS[size],
          "--lg-dialog-radius": "20px",
        } as CSSProperties
      }
    >
      <div className="mt-3">{children}</div>
    </Dialog>
  );
}
