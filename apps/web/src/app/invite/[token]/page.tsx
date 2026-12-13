import { sha256Hex } from "@dev-tower/core";
import Link from "next/link";
import { getAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { ROLE_NAMES, type Role } from "@/lib/members";
import { AcceptInvite } from "./AcceptInvite";

export const metadata = { title: "Invite · Dev Tower" };

/** An invite link: says who it's for, then joins once the right person is signed in with Passkey + 2FA. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.workspaceInvite.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { workspace: { select: { name: true, owner: { select: { name: true } } } } },
  });
  const access = await getAccess();
  const valid = invite && !invite.acceptedAt && !invite.cancelledAt && invite.expiresAt > new Date();

  let body;
  if (!invite || !valid) {
    body = <p className="t-sm c-muted">This invite isn&apos;t valid any more: it was used, cancelled or is over 7 days old. Ask for a new one.</p>;
  } else {
    const what = (
      <p className="t-sm" style={{ margin: 0 }}>
        {invite.workspace.owner.name} invited <strong>{invite.email}</strong> to <strong>{invite.workspace.name}</strong> as {ROLE_NAMES[invite.role as Role]}.
      </p>
    );
    if (!access) {
      body = (
        <>
          {what}
          <p className="t-sm c-muted" style={{ margin: 0 }}>Sign in, or create an account, as {invite.email}. Then open this link again.</p>
          <Link className="dt-btn dt-btn-primary" href="/sign-in">Sign in</Link>
        </>
      );
    } else if (!access.gate.allowed) {
      body = (
        <>
          {what}
          <p className="t-sm c-muted" style={{ margin: 0 }}>Finish setting up your Passkey and 2FA first. Then open this link again.</p>
          <Link className="dt-btn dt-btn-primary" href="/onboarding/security">Finish setup</Link>
        </>
      );
    } else if (access.user.email.toLowerCase() !== invite.email.toLowerCase()) {
      body = (
        <>
          {what}
          <p className="t-sm c-muted" style={{ margin: 0 }}>You&apos;re signed in as {access.user.email}. Sign in as {invite.email} to accept it.</p>
        </>
      );
    } else {
      body = (
        <>
          {what}
          <AcceptInvite token={token} workspace={invite.workspace.name} />
        </>
      );
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="ui-row" style={{ padding: "20px 24px" }}>
        <span className="ui-row" style={{ fontWeight: 600, fontSize: 15 }}>
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </span>
      </header>
      <main id="main" className="ui-main" style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "6vh 16px 48px" }}>
        <div className="dt-panel ui-col" style={{ width: 440, maxWidth: "100%", padding: 32, gap: 16 }}>
          <h1 className="t-title">Join a workspace</h1>
          {body}
        </div>
      </main>
    </div>
  );
}
