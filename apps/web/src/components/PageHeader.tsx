import type { ReactNode } from "react";

/** Page title row inside the shell: title, optional subtitle, actions on the right. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
      <div className="ui-col" style={{ gap: 2 }}>
        <h1 className="t-title">{title}</h1>
        {subtitle && <span className="t-sm c-muted">{subtitle}</span>}
      </div>
      {actions && <div className="ui-row ui-wrap">{actions}</div>}
    </div>
  );
}
