import Link from "next/link";
import type { ReactNode } from "react";

/** Auth-Recover / Auth-RecoverEmail: the sign-in page's frame, open to anyone. */
export default function RecoverLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="ui-row" style={{ padding: "20px 24px" }}>
        <Link href="/sign-in" className="ui-row" style={{ fontWeight: 600, fontSize: 15, color: "var(--ink)", textDecoration: "none" }}>
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </Link>
      </header>
      <main
        id="main"
        className="ui-main"
        style={{ flex: 1, display: "flex", flexDirection: "row", alignItems: "flex-start", justifyContent: "center", padding: "6vh 16px 48px" }}
      >
        {children}
      </main>
      <footer className="ui-row t-sm c-muted" style={{ padding: "16px 24px", justifyContent: "center", gap: 16 }}>
        Passkey + 2FA required on every account
        <Link href="/privacy">Privacy</Link>
        <Link href="/status">Status</Link>
      </footer>
    </div>
  );
}
