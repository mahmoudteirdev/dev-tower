"use client";

import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from "react";

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  help?: ReactNode;
  /** Replaces the help text and marks the input invalid. */
  error?: ReactNode;
  /**
   * For new secret values: a password input that only accepts paste.
   * No reveal toggle; the caller clears it on close.
   */
  pasteOnly?: boolean;
}

/** `dt-field` + `dt-input`: label 12px above, help or error 13px below. */
export function Field({
  label,
  help,
  error,
  pasteOnly,
  type,
  autoComplete,
  spellCheck,
  className,
  ...rest
}: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!pasteOnly || !input) return;
    const blockTyping = (e: InputEvent) => {
      if (e.inputType.startsWith("insert") && e.inputType !== "insertFromPaste") e.preventDefault();
    };
    input.addEventListener("beforeinput", blockTyping);
    return () => input.removeEventListener("beforeinput", blockTyping);
  }, [pasteOnly]);

  const note = error ?? help;
  return (
    <div className={["dt-field", className].filter(Boolean).join(" ")}>
      <label htmlFor={id}>{label}</label>
      <input
        ref={inputRef}
        id={id}
        className="dt-input"
        {...rest}
        type={pasteOnly ? "password" : type}
        autoComplete={pasteOnly ? "off" : autoComplete}
        spellCheck={pasteOnly ? false : spellCheck}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
      />
      {note && (
        <span id={noteId} className={error ? "dt-field-error" : "dt-field-help"}>
          {note}
        </span>
      )}
    </div>
  );
}
