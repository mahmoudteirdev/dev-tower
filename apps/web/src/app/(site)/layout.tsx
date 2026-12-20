import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/site/Logo";
import { SiteNav } from "@/components/site/SiteNav";

/** Public pages: no session or database here, so they load for anyone. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main" className="ui-skip">Skip to content</a>
      <header style={{ borderBottom: "1px solid var(--line)" }}>
        <div className="s-wrap s-nav">
          <Link href="/product" className="s-brand">
            <Logo />
            Dev Tower
          </Link>
          <SiteNav />
          <span style={{ flex: 1 }} />
          <Link href="/sign-in">Sign in</Link>
          <Link className="dt-btn dt-btn-primary" href="/sign-in">Start free</Link>
        </div>
      </header>
      <main id="main" style={{ flex: 1 }}>{children}</main>
      <footer className="s-footer">
        <div className="s-wrap ui-row ui-wrap" style={{ gap: 24 }}>
          <span className="ui-row" style={{ gap: 8, fontWeight: 600 }}>
            <Logo size={20} />
            Dev Tower
          </span>
          <span className="t-sm c-muted">The control tower for your side projects.</span>
          <span style={{ flex: 1 }} />
          <Link href="/security">Security</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/docs">Docs</Link>
          <Link href="/status">Status</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/security/disclosure">Report a vulnerability</Link>
        </div>
      </footer>
    </div>
  );
}
