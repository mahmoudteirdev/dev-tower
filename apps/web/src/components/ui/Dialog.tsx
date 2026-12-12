"use client";

import { Lock } from "lucide-react";
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";

export interface DialogProps {
  open: boolean;
  /** Called on Esc, Cancel, or when the dialog closes for any other reason. */
  onClose: () => void;
  title: ReactNode;
  /** `vault` (default) for step-up and invite: lock icon on a vault-soft head. `plain` for other confirms. */
  tone?: "vault" | "plain";
  icon?: ReactNode;
  children: ReactNode;
  primary: {
    label: ReactNode;
    variant?: ButtonVariant;
    disabled?: boolean;
    loading?: boolean;
    loadingLabel?: string;
  };
  /** Runs on the primary button or Enter. Enter does nothing while the primary is disabled. */
  onConfirm: () => void;
  cancelLabel?: string;
}

/**
 * `dt-dialog` on a native `<dialog>`: the browser traps focus, closes on Esc and
 * returns focus to the control that opened it. Focus starts on the first field,
 * or on the primary button when there is none.
 */
export function Dialog({
  open,
  onClose,
  title,
  tone = "vault",
  icon,
  children,
  primary,
  onConfirm,
  cancelLabel = "Cancel",
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const first =
        dialog.querySelector<HTMLElement>(".dt-dialog-body :is(input, select, textarea):not(:disabled)") ??
        dialog.querySelector<HTMLElement>(".dt-dialog-foot button[type=submit]");
      first?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!primary.disabled && !primary.loading) onConfirm();
  }

  return (
    <dialog ref={ref} className="dt-dialog" aria-labelledby={titleId} onClose={onClose}>
      <form onSubmit={submit}>
        <div className={tone === "plain" ? "dt-dialog-head dt-dialog-head-plain" : "dt-dialog-head"}>
          {icon ?? (tone === "vault" && <Lock className="dt-icon" aria-hidden />)}
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="dt-dialog-body">{children}</div>
        <div className="dt-dialog-foot">
          <Button variant="ghost" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={primary.variant ?? "primary"}
            disabled={primary.disabled}
            loading={primary.loading}
            loadingLabel={primary.loadingLabel}
          >
            {primary.label}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
