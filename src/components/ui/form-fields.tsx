"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Input } from "glisse";
import { FieldError } from "@/components/ui/field-error";
import { Select } from "@/components/ui/select";

export const FORM_LABEL_CLASS = "text-[13px] font-medium text-slate-700";

export function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="glass-panel space-y-3 rounded-2xl p-4 sm:p-5"
    >
      <h2 id={titleId} className="text-sm font-semibold text-slate-800">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function FormTextField({
  label,
  name,
  error,
  onClearError,
  ...props
}: ComponentProps<typeof Input> & {
  label: string;
  name: string;
  error?: string;
  onClearError?: (name: string) => void;
}) {
  const errId = error ? `${name}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1.5">
        <span className={FORM_LABEL_CLASS}>{label}</span>
        <Input
          name={name}
          size="lg"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errId}
          onValueChange={() => onClearError?.(name)}
          {...props}
        />
      </label>
      <FieldError id={errId} message={error} />
    </div>
  );
}

export function FormNumberField({
  label,
  name,
  defaultValue,
  max = 100000,
  error,
  onClearError,
}: {
  label: string;
  name: string;
  defaultValue?: number | null;
  max?: number;
  error?: string;
  onClearError?: (name: string) => void;
}) {
  const errId = error ? `${name}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1.5">
        <span className={FORM_LABEL_CLASS}>{label}</span>
        <Input
          name={name}
          type="number"
          min={0}
          max={max}
          step={1}
          dir="ltr"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errId}
          onValueChange={() => onClearError?.(name)}
          defaultValue={
            defaultValue !== null && defaultValue !== undefined
              ? String(defaultValue)
              : ""
          }
          size="lg"
        />
      </label>
      <FieldError id={errId} message={error} />
    </div>
  );
}

export function FormSelectField({
  label,
  name,
  items,
  defaultValue,
  value,
  onValueChange,
  searchable,
  onQuickAdd,
  className,
}: {
  label: string;
  name: string;
  items: readonly { value: string; label: string }[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  searchable?: boolean;
  onQuickAdd?: (initialLabel: string) => void;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5${className ? ` ${className}` : ""}`}>
      <span className={FORM_LABEL_CLASS}>{label}</span>
      <Select
        name={name}
        items={items}
        defaultValue={defaultValue}
        value={value}
        onValueChange={onValueChange}
        searchable={searchable}
        onQuickAdd={onQuickAdd}
        size="lg"
      />
    </label>
  );
}
