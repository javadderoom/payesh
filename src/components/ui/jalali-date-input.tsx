"use client";

import { useState } from "react";
import { Input } from "glisse";
import { formatJalaliDate, parseJalaliDate } from "@/core/jalali";

export interface JalaliDateInputProps {
  id?: string;
  name?: string;
  label?: string;
  value?: Date | null;
  onChange?: (date: Date | null) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Text field for a Jalali date (YYYY/MM/DD). Persian digits are normalized by
 * the core parser; an unparsable value is flagged instead of silently kept.
 */
export function JalaliDateInput({
  id,
  name,
  label,
  value,
  onChange,
  required,
  disabled,
  placeholder = "۱۴۰۵/۰۱/۰۱",
}: JalaliDateInputProps) {
  const [text, setText] = useState(() => formatJalaliDate(value ?? null));
  const [invalid, setInvalid] = useState(false);

  const commit = (raw: string) => {
    if (!raw.trim()) {
      setInvalid(false);
      onChange?.(null);
      return;
    }
    try {
      const date = parseJalaliDate(raw);
      setInvalid(false);
      onChange?.(date);
    } catch {
      setInvalid(true);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <label htmlFor={id} className="text-sm font-medium text-slate-700">
          {label}
        </label>
      ) : null}
      <Input
        id={id}
        name={name}
        value={text}
        onValueChange={(next) => {
          setText(next);
          if (!next.trim()) commit(next);
        }}
        onBlur={() => commit(text)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(text);
          }
        }}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        inputMode="numeric"
        size="lg"
        style={{ minHeight: 44 }}
      />
      {invalid ? (
        <span className="text-xs text-red-600">
          تاریخ شمسی معتبر نیست؛ نمونه درست: ۱۴۰۵/۰۱/۰۱
        </span>
      ) : null}
    </div>
  );
}
