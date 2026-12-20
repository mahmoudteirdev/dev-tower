"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/product", label: "Product" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

/** Site header links; the current section is marked for screen readers and styled brighter. */
export function SiteNav() {
  const path = usePathname();
  // "/" shows the landing page to signed-out visitors.
  const current = (href: string) => (href === "/product" ? path === "/" || path === "/product" : path === href || path.startsWith(`${href}/`));
  return (
    <nav aria-label="Site" className="ui-row" style={{ gap: 24 }}>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={current(l.href) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
