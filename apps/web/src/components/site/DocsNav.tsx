"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Only pages that exist are listed: no link here leads to a 404. */
const DOCS = [
  { href: "/docs", label: "Quickstart" },
  { href: "/docs/mcp", label: "Connect an AI agent" },
  { href: "/docs/recovery-kit", label: "Recovery Kit and restore" },
  { href: "/docs/cli", label: "CLI commands" },
];

export function DocsNav() {
  const path = usePathname();
  return (
    <nav aria-label="Docs" className="s-docs-nav">
      {DOCS.map((p) => (
        <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
