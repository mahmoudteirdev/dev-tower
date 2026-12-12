"use client";

import { useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";

const LENGTH = 6;

export interface OtpInputProps {
  /** Up to 6 digits, filled from the left. Set it to "" to clear the cells after a wrong code. */
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  label?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** id of the error or help text below, read out with the group. */
  describedBy?: string;
}

/** `dt-otp`: 6 tabular cells. Accepts paste and moves focus cell to cell. */
export function OtpInput({
  value,
  onChange,
  onComplete,
  label = "6-digit code",
  invalid,
  disabled,
  describedBy,
}: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // Keys and autofill can arrive before React re-renders, so handlers read the latest value from here.
  const latest = useRef(value);
  const focusCell = (i: number) => refs.current[Math.min(i, LENGTH - 1)]?.focus();

  // No deps: a code typed and cleared in one batch never changes `value`, so sync after every render.
  useLayoutEffect(() => {
    latest.current = value;
    // When the caller clears a wrong code, start again from the first cell.
    const active = document.activeElement as HTMLInputElement;
    if (value === "" && active !== refs.current[0] && refs.current.includes(active)) focusCell(0);
  });

  function commit(next: string) {
    latest.current = next;
    onChange(next);
    focusCell(next.length);
    if (next.length === LENGTH) onComplete?.(next);
  }

  // Cells fill left to right, so typing into cell i rewrites from i.
  function insert(i: number, digits: string) {
    const cur = latest.current;
    const at = Math.min(i, cur.length);
    commit((cur.slice(0, at) + digits + cur.slice(at + digits.length)).slice(0, LENGTH));
  }

  function onPaste(i: number, e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const digits = e.clipboardData.getData("text").replace(/\D/g, "");
    if (digits) insert(i, digits);
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    const cur = latest.current;
    if (e.key === "Backspace") {
      e.preventDefault();
      const at = cur[i] ? i : i - 1;
      if (at < 0) return;
      latest.current = cur.slice(0, at) + cur.slice(at + 1);
      onChange(latest.current);
      focusCell(at);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusCell(Math.max(i - 1, 0));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusCell(Math.min(i + 1, cur.length));
    }
  }

  return (
    <div className="dt-otp" role="group" aria-label={label} aria-describedby={describedBy}>
      {Array.from({ length: LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={value[i] ?? ""}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1} of ${LENGTH}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          onFocus={(e) => {
            if (i > latest.current.length) focusCell(latest.current.length);
            else e.target.select();
          }}
          onChange={(e) => {
            // One event can carry several digits (autofill, fast insert): spread them across cells.
            let digits = e.target.value.replace(/\D/g, "");
            const old = latest.current[i];
            if (old && digits.length > 1) digits = digits.replace(old, "");
            if (digits) insert(i, digits);
          }}
          onPaste={(e) => onPaste(i, e)}
          onKeyDown={(e) => onKeyDown(i, e)}
        />
      ))}
    </div>
  );
}
