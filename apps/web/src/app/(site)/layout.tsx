import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNav } from "@/components/site/SiteNav";

/** Public pages: no session or database here, so they load for anyone. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main" className="ui-skip">Skip to content</a>
      <header>
        <div className="s-wrap s-nav">
          <Link href="/product" className="s-brand">
            <span className="ui-brand-mark" aria-hidden />
            Dev Tower
          </Link>
          <SiteNav />
          <Link href="/sign-in">Sign in</Link>
          <Link className="dt-btn" href="/sign-in">Start free</Link>
        </div>
      </header>
      <main id="main" style={{ flex: 1 }}>{children}</main>
      <footer className="s-footer">
        <div className="s-wrap">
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
