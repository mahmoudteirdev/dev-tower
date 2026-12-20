"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Only pages that exist are listed: no link here leads to a 404. */
export const DOCS = [
  { group: "Get started", pages: [{ href: "/docs", label: "Quickstart" }] },
  {
    group: "Guides",
    pages: [
      { href: "/docs/mcp", label: "Connect an AI agent (MCP)" },
      { href: "/docs/recovery-kit", label: "Recovery Kit and restore" },
    ],
  },
  { group: "Reference", pages: [{ href: "/docs/cli", label: "CLI commands" }] },
];

export function DocsNav() {
  const path = usePathname();
  return (
    <nav aria-label="Docs" className="s-docs-nav">
      {DOCS.map((g) => (
        <div key={g.group} className="ui-col" style={{ gap: 2 }}>
          <span className="t-label c-muted" style={{ padding: "6px 10px" }}>{g.group}</span>
          {g.pages.map((p) => (
            <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined}>
              {p.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
