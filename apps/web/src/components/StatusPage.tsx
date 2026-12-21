import Link from "next/link";
import type { ReactNode } from "react";

/** The plain frame around sign-in-like pages: brand, one centred card, footer. No session needed. */
export function PlainFrame({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="ui-row" style={{ padding: "20px 24px" }}>
        <span className="ui-row" style={{ fontWeight: 600, fontSize: 15 }}>
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </span>
        <Link href="/docs" className="t-sm" style={{ marginInlineStart: "auto" }}>Help</Link>
      </header>
      <main
        id="main"
        className="ui-main"
        style={{ flex: 1, display: "flex", flexDirection: "row", alignItems: "flex-start", justifyContent: "center", padding: "6vh 16px 48px" }}
      >
        {children}
      </main>
      <footer className="ui-row ui-wrap t-sm c-muted" style={{ padding: "16px 24px", justifyContent: "center", gap: 16 }}>
        Passkey + 2FA required on every account
        <Link href="/privacy">Privacy</Link>
        <Link href="/status">Status</Link>
      </footer>
    </div>
  );
}

/** The same card inside the app, where the sidebar stays usable. */
export function InShell({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", justifyContent: "center", paddingTop: "4vh" }}>{children}</div>;
}

/** 404 for unknown addresses, and for projects or runs that aren't there or aren't yours (it doesn't say which). */
export function NotFoundCard() {
  return (
    <StatusCard
      code="404"
      title="That page doesn’t exist"
      body="The project may have been removed, or the link is from an older scan."
      // "/" is the Command Center when signed in and the home page when not.
      actions={<Link className="dt-btn dt-btn-primary" href="/">Go to Dev Tower</Link>}
    />
  );
}

/** Web-Errors: code, what happened, why, one way on. */
export function StatusCard({ code, title, body, actions, reference }: { code: string; title: string; body: ReactNode; actions: ReactNode; reference?: ReactNode }) {
  return (
    <div className="dt-panel ui-content" style={{ width: 440, maxWidth: "100%", padding: 32, gap: 16 }}>
      <span className="t-metric c-subtle">{code}</span>
      <h1 className="t-title">{title}</h1>
      <p className="t-sm c-muted" style={{ margin: 0 }}>{body}</p>
      <div className="ui-row ui-wrap">{actions}</div>
      {reference && <span className="t-codesm c-subtle" suppressHydrationWarning>{reference}</span>}
    </div>
  );
}
