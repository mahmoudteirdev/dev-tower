import Link from "next/link";
import type { ReactNode } from "react";

export interface KpiProps {
  label: string;
  /** Use "—" with a `title` saying why when the value is unknown; never 0 for unknown. */
  value: ReactNode;
  hint?: ReactNode;
  /** A link KPI opens its filtered list. */
  href?: string;
}

/** `ui-kpi`: number + word. */
export function Kpi({ label, value, hint, href }: KpiProps) {
  const content = (
    <>
      <span className="t-label c-muted">{label}</span>
      <span className="t-metric">{value}</span>
      {hint && <span className="ui-kpi-hint">{hint}</span>}
    </>
  );
  return href ? (
    <Link href={href} className="ui-kpi">
      {content}
    </Link>
  ) : (
    <div className="ui-kpi">{content}</div>
  );
}
