import type { CSSProperties, ReactNode } from "react";

/** Strips under one set of columns (a `grid-template-columns` value), so cells line up down the board. */
export function StripList({ label, columns, children }: { label: string; columns?: string; children: ReactNode }) {
  return (
    <ul className="strips" aria-label={label} style={columns ? ({ "--cols": columns } as CSSProperties) : undefined}>
      {children}
    </ul>
  );
}

/**
 * One strip. `danger` and `warn` push it out of line and colour it, so give it
 * a cell that says why: colour and position never carry the message alone.
 */
export function Strip({ tone, children }: { tone?: "danger" | "warn"; children: ReactNode }) {
  return <li className={tone ? `strip is-${tone}` : "strip"}>{children}</li>;
}
