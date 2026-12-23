import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "ok" | "warn" | "danger";

/** `dt-badge`: a state as one coloured word. The word carries the meaning, so write it in sentence case. */
export function Badge({ tone = "neutral", className, children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  const cls = ["dt-badge", tone !== "neutral" && `dt-badge-${tone}`, className].filter(Boolean).join(" ");
  return <span className={cls}>{children}</span>;
}
