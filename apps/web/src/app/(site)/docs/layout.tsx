import type { ReactNode } from "react";
import { DocsNav } from "@/components/site/DocsNav";

/** Docs: 240px sticky nav beside a 760px article. */
export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="s-wrap s-docs">
      <DocsNav />
      <article className="s-prose">{children}</article>
    </div>
  );
}
