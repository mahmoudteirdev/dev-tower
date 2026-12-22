import type { CSSProperties, ReactNode } from "react";

/**
 * Strips under one set of columns (a `grid-template-columns` value), so cells line up down the board.
 * `narrow` is the set for small screens; the name takes a row of its own there.
 */
export function StripList({ label, columns, narrow, children }: { label: string; columns?: string; narrow?: string; children: ReactNode }) {
  return (
    <ul className="strips" aria-label={label} style={{ "--cols": columns, "--cols-narrow": narrow } as CSSProperties}>
      {children}
    </ul>
  );
}

/**
 * One strip. A tone pushes it out of line and colours it, so give it a cell
 * that says why: colour and position never carry the message alone. `danger` is
 * filled, for what can't wait; `danger-soft` and `warn` are tinted.
 */
export function Strip({ tone, children }: { tone?: "danger" | "danger-soft" | "warn"; children: ReactNode }) {
  return <li className={tone ? `strip is-${tone}` : "strip"}>{children}</li>;
}
