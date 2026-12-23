import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNav } from "@/components/site/SiteNav";
import "./site.css";

/** Headlines on the public pages; the app itself stays in Geist. */
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" });

/** Public pages: no session or database here, so they load for anyone. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${archivo.variable} s-site`}>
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
          <Link href="/product" className="s-brand">Dev Tower</Link>
          <nav aria-label="Product pages">
            <Link href="/product">Product</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/docs">Docs</Link>
          </nav>
          <nav aria-label="Trust pages">
            <Link href="/security">Security</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/status">Status</Link>
            <Link href="/security/disclosure">Report a vulnerability</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
