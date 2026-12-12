import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "ok" | "warn" | "danger" | "vault" | "beacon" | "plain";
export type EnvName = "local" | "preview" | "production";

type BadgeProps = { className?: string; dot?: boolean } & (
  | { tone?: BadgeTone; env?: never; children: ReactNode }
  | { env: EnvName; tone?: never; children?: ReactNode }
);

/**
 * `dt-badge`, 22px. The text carries the meaning; the dot is decorative.
 * `plain` has no dot. `env` badges are outlined and uppercase.
 */
export function Badge({ tone = "neutral", env, dot, className, children }: BadgeProps) {
  const showDot = dot ?? tone !== "plain";
  const cls = [
    "dt-badge",
    env ? `dt-badge-env dt-badge-${env}` : tone !== "neutral" && tone !== "plain" && `dt-badge-${tone}`,
    !showDot && "dt-badge-plain",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return <span className={cls}>{children ?? env}</span>;
}
