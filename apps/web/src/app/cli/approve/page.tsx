import Link from "next/link";
import { PlainFrame } from "@/components/StatusPage";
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

  let title = "Sign in the CLI";
  let body;
  if (!raw) {
    body = <CodeForm />;
  } else if (!login) {
    title = "That code wasn’t found";
    body = (
      <>
        <p>No sign-in request has the code {raw}. Check it against your terminal.</p>
        <CodeForm />
      </>
    );
  } else if (login.status === "PENDING" && login.expiresAt < now) {
    title = "This code expired";
    body = <p>Run <code className="dt-code">dt login</code> again for a new one.</p>;
  } else if (!access) {
    body = (
      <>
        <CodeBox code={login.userCode} />
        <p>Sign in to Dev Tower, then open this link again to approve it.</p>
        <Link className="dt-btn dt-btn-primary" href="/sign-in">Sign in</Link>
      </>
    );
  } else if (!access.gate.allowed) {
    body = (
      <>
        <CodeBox code={login.userCode} />
        <p>Finish setting up your Passkey and 2FA first. Then open this link again.</p>
        <Link className="dt-btn dt-btn-primary" href="/onboarding/security">Finish setup</Link>
      </>
    );
  } else if (login.status !== "PENDING" && login.userId !== access.user.id) {
    title = "This code was already used";
    body = <p>Run <code className="dt-code">dt login</code> again for a new one.</p>;
  } else {
    return (
      <PlainFrame>
        <CliApprove
          code={login.userCode}
          // Stored as "DESKTOP · Windows".
          device={login.device.replaceAll(" · ", ", ")}
          where={`${login.ip ? `IP ${login.ip}` : "Unknown network"}, ${formatWhen(login.createdAt, now)}`}
          initial={login.status === "DENIED" ? "denied" : login.status === "PENDING" ? "pending" : "approved"}
        />
      </PlainFrame>
    );
  }

  return (
    <PlainFrame>
      <div className="ui-narrow">
        <h1 className="t-title">{title}</h1>
        {body}
      </div>
    </PlainFrame>
  );
}

function CodeBox({ code }: { code: string }) {
  return (
    <div className="ui-col" style={{ gap: 4 }}>
      <span className="t-label">Code in your terminal</span>
      <span className="t-codesm" style={{ fontSize: 32, lineHeight: "40px", fontWeight: 600 }}>{code}</span>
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
