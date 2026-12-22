import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "ok" | "warn" | "danger" | "vault" | "beacon" | "plain";
export type EnvName = "local" | "preview" | "production";

type BadgeProps = { className?: string; /** No effect; goes when its last callers do (stage R9). */ dot?: boolean } & (
  | { tone?: BadgeTone; env?: never; children: ReactNode }
  | { env: EnvName; tone?: never; children?: ReactNode }
);

/** `dt-badge`: a state as one coloured word. The word carries the meaning, so write it in sentence case. */
export function Badge({ tone = "neutral", env, className, children }: BadgeProps) {
  const cls = [
    "dt-badge",
    env ? `dt-badge-${env}` : tone !== "neutral" && tone !== "plain" && `dt-badge-${tone}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return <span className={cls}>{children ?? env}</span>;
}
