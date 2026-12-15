"use client";

import { Toaster, toast } from "sonner";

/**
 * App-wide notification host. Mount it once (root layout) and raise toasts
 * from any client code with `toast`, for example `toast.error("...")`.
 */
export function ToastProvider() {
  return (
    <Toaster
      dir="rtl"
      position="top-right"
      theme="light"
      offset={16}
      mobileOffset={12}
      gap={10}
      closeButton
      toastOptions={{ duration: 5000 }}
    />
  );
}

export { toast };
