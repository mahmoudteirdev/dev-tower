import type { ReactNode } from "react";

export interface PanelProps {
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** `dt-panel`. With a title it gets a head row with a line under it. */
export function Panel({ title, actions, className, children }: PanelProps) {
  return (
    <section className={["dt-panel", className].filter(Boolean).join(" ")}>
      {title && (
        <div className="dt-panel-head">
          <h2 className="dt-panel-title">{title}</h2>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
