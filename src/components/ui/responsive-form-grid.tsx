import type { ReactNode } from "react";

export interface ResponsiveFormGridProps {
  /** Cap on desktop columns; tablet is always at most 2, mobile always 1. */
  columns?: 2 | 3;
  className?: string;
  children: ReactNode;
}

/**
 * Enforces the row-density rules of the design brief: one column on phones,
 * at most two on tablets, and two or three on desktop.
 */
export function ResponsiveFormGrid({
  columns = 2,
  className = "",
  children,
}: ResponsiveFormGridProps) {
  return (
    <div
      className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
        columns === 3 ? "lg:grid-cols-3" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
