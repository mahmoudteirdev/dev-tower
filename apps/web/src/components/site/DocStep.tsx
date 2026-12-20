import type { ReactNode } from "react";

/** One numbered step of a guide: title, a line of explanation, then usually a terminal. */
export function DocStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="ui-col" style={{ gap: 10 }}>
      <div className="ui-row" style={{ gap: 10 }}>
        <span className="s-step" aria-hidden>{n}</span>
        <h2 className="t-heading">{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** Page title block shared by every docs page. */
export function DocHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: ReactNode }) {
  return (
    <div className="ui-col" style={{ gap: 10 }}>
      <span className="s-eyebrow">{eyebrow}</span>
      <h1 className="s-h1" style={{ fontSize: 44 }}>{title}</h1>
      <p className="s-lead">{lead}</p>
    </div>
  );
}
