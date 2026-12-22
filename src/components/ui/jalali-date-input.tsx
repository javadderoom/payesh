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
  placeholder = "1405/01/01",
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
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={id} className="text-[13px] font-medium text-slate-700">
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
        dir="ltr"
        inputMode="numeric"
        size="lg"
      />
      {invalid ? (
        <span className="text-xs text-red-600">
          تاریخ شمسی معتبر نیست؛ نمونه درست:{" "}
          <span dir="ltr" className="inline-block">
            1405/01/01
          </span>
        </span>
      ) : null}
    </div>
  );
}
