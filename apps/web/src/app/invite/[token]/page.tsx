import { sha256Hex } from "@dev-tower/core";
import Link from "next/link";
import { PlainFrame } from "@/components/StatusPage";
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
    body = <p>It was used, cancelled or is over 7 days old. Ask for a new one.</p>;
  } else {
    const what = (
      <p>
        {invite.workspace.owner.name} invited <strong>{invite.email}</strong> to <strong>{invite.workspace.name}</strong> as {ROLE_NAMES[invite.role as Role]}.
      </p>
    );
    if (!access) {
      body = (
        <>
          {what}
          <p>Sign in, or create an account, as {invite.email}. Then open this link again.</p>
          <Link className="dt-btn dt-btn-primary" href="/sign-in">Sign in</Link>
        </>
      );
    } else if (!access.gate.allowed) {
      body = (
        <>
          {what}
          <p>Finish setting up your Passkey and 2FA first. Then open this link again.</p>
          <Link className="dt-btn dt-btn-primary" href="/onboarding/security">Finish setup</Link>
        </>
      );
    } else if (access.user.email.toLowerCase() !== invite.email.toLowerCase()) {
      body = (
        <>
          {what}
          <p>You&apos;re signed in as {access.user.email}. Sign in as {invite.email} to accept it.</p>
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
    <PlainFrame>
      <div className="ui-narrow">
        <h1 className="t-title">{invite && valid ? `Join ${invite.workspace.name}` : "This invite isn’t valid any more"}</h1>
        {body}
      </div>
    </PlainFrame>
  );
}
