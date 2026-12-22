import { CheckCircle, Lock, Warning, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

export type AlertTone = "ok" | "warn" | "danger" | "vault";

const ICONS = { ok: CheckCircle, warn: Warning, danger: WarningCircle, vault: Lock };

export interface AlertProps {
  tone: AlertTone;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** `dt-alert`: icon · text · optional action. State the fact, then the fix. */
export function Alert({ tone, title, body, action, className }: AlertProps) {
  const Icon = ICONS[tone];
  return (
    <div className={["dt-alert", `dt-alert-${tone}`, className].filter(Boolean).join(" ")}>
      <Icon className="dt-icon" aria-hidden />
      <div>
        <div className="dt-alert-title">{title}</div>
        {body && <div className="dt-alert-body">{body}</div>}
      </div>
      {action}
    </div>
  );
}
