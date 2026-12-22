import type { ReactNode } from "react";

/** One numbered step of a guide: title, a line of explanation, then usually a terminal. */
export function DocStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="ui-col" style={{ gap: 10 }}>
      <h2 className="t-heading">{n}. {title}</h2>
      {children}
    </section>
  );
}

/** Page title block shared by every docs page. */
export function DocHead({ title, lead }: { title: string; lead: ReactNode }) {
  return (
    <div className="ui-col" style={{ gap: 10 }}>
      <h1 className="t-title">{title}</h1>
      <p className="s-text">{lead}</p>
    </div>
  );
}
