import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  /** Names the action and its object ("Copy STRIPE_SECRET_KEY"). Required: the button has no text. */
  label: string;
  icon: ReactNode;
  size?: "sm" | "touch";
}

/** `dt-iconbtn`: 28px square, 44px on touch. */
export function IconButton({ label, icon, size = "sm", className, type = "button", ...rest }: IconButtonProps) {
  const cls = ["dt-iconbtn", size === "touch" && "dt-iconbtn-touch", className].filter(Boolean).join(" ");
  return (
    <button type={type} className={cls} aria-label={label} title={label} {...rest}>
      {icon}
    </button>
  );
}
