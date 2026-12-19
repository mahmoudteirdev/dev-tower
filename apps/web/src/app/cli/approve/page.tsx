import Link from "next/link";
import { getAccess } from "@/lib/access";
import { normalizeUserCode } from "@/lib/cli";
import prisma from "@/lib/db";
import { formatWhen } from "@/lib/workspace";
import { CliApprove } from "./CliApprove";

export const metadata = { title: "Approve CLI sign-in · Dev Tower" };

/** Approve a `dt login`: shows the code the terminal printed; approving needs step-up. */
export default async function CliApprovePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code: raw } = await searchParams;
  const code = raw ? normalizeUserCode(raw) : null;
  const login = code ? await prisma.cliLogin.findUnique({ where: { userCode: code } }) : null;
  const access = await getAccess();
  const now = new Date();

  let body;
  if (!raw) {
    body = <CodeForm />;
  } else if (!login) {
    body = (
      <>
        <p className="t-sm c-muted" style={{ margin: 0 }}>No sign-in request has the code {raw}. Check it against your terminal.</p>
        <CodeForm />
      </>
    );
  } else if (login.status === "PENDING" && login.expiresAt < now) {
    body = <p className="t-sm c-muted" style={{ margin: 0 }}>This code expired. Run <code className="dt-code">dt login</code> again for a new one.</p>;
  } else if (!access) {
    body = (
      <>
        <CodeBox code={login.userCode} />
        <p className="t-sm c-muted" style={{ margin: 0 }}>Sign in to Dev Tower, then open this link again to approve it.</p>
        <Link className="dt-btn dt-btn-primary" href="/sign-in">Sign in</Link>
      </>
    );
  } else if (!access.gate.allowed) {
    body = (
      <>
        <CodeBox code={login.userCode} />
        <p className="t-sm c-muted" style={{ margin: 0 }}>Finish setting up your Passkey and 2FA first. Then open this link again.</p>
        <Link className="dt-btn dt-btn-primary" href="/onboarding/security">Finish setup</Link>
      </>
    );
  } else if (login.status !== "PENDING" && login.userId !== access.user.id) {
    body = <p className="t-sm c-muted" style={{ margin: 0 }}>This code was already used. Run <code className="dt-code">dt login</code> again for a new one.</p>;
  } else {
    body = (
      <CliApprove
        code={login.userCode}
        device={login.device}
        where={`${login.ip ? `IP ${login.ip}` : "Unknown network"} · ${formatWhen(login.createdAt, now)}`}
        initial={login.status === "DENIED" ? "denied" : login.status === "PENDING" ? "pending" : "approved"}
      />
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="ui-row" style={{ padding: "20px 24px" }}>
        <span className="ui-row" style={{ fontWeight: 600, fontSize: 15 }}>
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </span>
      </header>
      <main id="main" className="ui-main" style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "6vh 16px 48px" }}>
        <div className="dt-panel ui-col" style={{ width: 440, maxWidth: "100%", padding: 32, gap: 16 }}>
          <h1 className="t-title">Approve CLI sign-in</h1>
          {body}
        </div>
      </main>
      <footer className="t-sm c-muted" style={{ padding: "16px 24px", textAlign: "center" }}>Passkey + 2FA required on every account</footer>
    </div>
  );
}

function CodeBox({ code }: { code: string }) {
  return (
    <div className="ui-col" style={{ gap: 4 }}>
      <span className="t-label">Code in your terminal</span>
      <span className="t-codesm" style={{ fontSize: 28, letterSpacing: "0.12em", fontWeight: 600 }}>{code}</span>
    </div>
  );
}

/** Plain GET form: works before any JavaScript loads. */
function CodeForm() {
  return (
    <form method="get" className="ui-col" style={{ gap: 12 }}>
      <label className="ui-col" style={{ gap: 6 }}>
        <span className="t-label">Code in your terminal</span>
        <input name="code" className="dt-input" placeholder="WDJB-MJHT" autoComplete="off" spellCheck={false} required maxLength={12} style={{ textTransform: "uppercase" }} />
      </label>
      <button type="submit" className="dt-btn dt-btn-primary">Continue</button>
    </form>
  );
}
