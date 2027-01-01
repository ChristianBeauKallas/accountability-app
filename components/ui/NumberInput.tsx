"use client";

import { useEffect, useRef, useState } from "react";

// Whole-number input that can be typed into freely. `onChange` always receives
// a value clamped to [min, max]; the text itself is tidied up on blur.
export function NumberInput({
  value,
  min,
  max,
  onChange,
  className,
  ...props
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "min" | "max" | "onChange" | "type">) {
  const [draft, setDraft] = useState<string | null>(null);
  const emitted = useRef(value);

  // A change from elsewhere (the −/+ buttons) replaces whatever was being typed.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setDraft(null);
    }
  }, [value]);

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={draft ?? String(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        // Keep a typed "." visible so "4.5" reads as 4, not 45.
        const [whole, ...rest] = e.target.value.replace(/[^\d.]/g, "").split(".");
        const digits = whole.slice(0, String(max).length);
        const next = Math.min(max, Math.max(min, Number(digits)));
        setDraft([digits, ...rest].join("."));
        emitted.current = next;
        onChange(next);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={className}
    />
  );
}
