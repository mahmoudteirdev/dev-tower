import { Lock } from "@phosphor-icons/react/dist/ssr";
import type { ComponentPropsWithRef, ReactNode } from "react";

export type ButtonVariant = "default" | "primary" | "ghost" | "danger" | "vault";
export type ButtonSize = "sm" | "md" | "touch";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
  /** The -ing label shown while loading ("Backing up…"). Both labels share one grid cell, so the width holds. */
  loadingLabel?: string;
}

/** `dt-btn`. One `primary` per view. `vault` = the action will ask for step-up, so it leads with a lock. */
export function Button({
  variant = "default",
  size = "md",
  icon,
  loading = false,
  loadingLabel,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const cls = [
    "dt-btn",
    variant !== "default" && `dt-btn-${variant}`,
    size !== "md" && `dt-btn-${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const lead = variant === "vault" ? <Lock className="dt-icon" aria-hidden /> : icon;

  return (
    <button
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {/* The busy dot only replaces an existing lead icon, so the width never changes. */}
      {lead && (loading ? <span className="dt-btn-busy-dot" aria-hidden /> : lead)}
      {loadingLabel ? (
        <span className="dt-btn-labels">
          <span aria-hidden={loading}>{children}</span>
          <span aria-hidden={!loading}>{loadingLabel}</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
