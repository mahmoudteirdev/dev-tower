import type { ReactNode } from "react";

/** One numbered step of a guide: title, a line of explanation, then usually a terminal. */
export function DocStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="s-step ui-col" style={{ gap: 12 }}>
      <h2 className="s-h3"><b>{n}</b> {title}</h2>
      {children}
    </section>
  );
}

/** Page title block shared by every docs page. */
export function DocHead({ title, lead }: { title: string; lead: ReactNode }) {
  return (
    <div>
      <h1 className="s-h1">{title}</h1>
      <p className="s-lead">{lead}</p>
    </div>
  );
}
