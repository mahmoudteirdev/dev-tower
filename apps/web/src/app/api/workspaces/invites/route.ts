import { sha256Hex } from "@dev-tower/core";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { emailMode, linkOrigin, sendEmail } from "@/lib/email";
import { requireWorkspaceRole, ROLE_NAMES, seatsUsed } from "@/lib/members";
import { billingState } from "@/lib/plans";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const INVITE_DAYS = 7;

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  role: z.enum(["ADMIN", "DEVELOPER", "VIEWER"]),
  stepUp: z.unknown().optional(),
});

function refuse(message: string, status = 409): never {
  throw new SecurityGateError(message, status, "INVITE_REFUSED");
}

/** Invites someone to the current workspace: admins only, a seat unless they're a client viewer, then step-up. */
export async function POST(request: Request) {
  try {
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    const ws = await requireWorkspaceRole(user.id, "ADMIN", { write: true });
    if (emailMode() === "off") refuse("Email delivery isn't set up, so invites can't be sent yet.", 503);
    if (await prisma.workspaceMember.findFirst({ where: { workspaceId: ws.id, user: { email: { equals: body.email, mode: "insensitive" } } } })) {
      refuse(`${body.email} is already in ${ws.name}.`);
    }
    const pending = { workspaceId: ws.id, email: body.email, acceptedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } };
    if (await prisma.workspaceInvite.findFirst({ where: pending })) refuse(`${body.email} already has an invite. Cancel it to send a new one.`);
    if (body.role !== "VIEWER") {
      const plan = billingState(ws.owner);
      if ((await seatsUsed(ws.ownerId)) >= plan.seats) {
        refuse(`All ${plan.seats} ${plan.seats === 1 ? "seat is" : "seats are"} in use. Add a seat, or invite a client viewer.`);
      }
    }

    // Adding access needs proof. Checks first, so a refused invite doesn't use it up.
    await requireStepUp(request.headers, "workspace.invite", body.stepUp);

    const token = randomBytes(32).toString("base64url");
    const invite = await prisma.workspaceInvite.create({
      data: {
        workspaceId: ws.id,
        email: body.email,
        role: body.role,
        tokenHash: sha256Hex(token),
        invitedById: user.id,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 3600_000),
      },
    });
    try {
      await sendEmail({
        to: body.email,
        subject: `Join ${ws.name} on Dev Tower`,
        paragraphs: [
          `${user.name} (${user.email}) invited you to the workspace ${ws.name} as ${ROLE_NAMES[body.role]}.`,
          `Sign in or create an account with this email address, ${body.email}. The link works once, for ${INVITE_DAYS} days.`,
        ],
        links: [{ label: "Open the invite", url: `${linkOrigin(request)}/invite/${token}` }],
      });
    } catch {
      // Nobody has this link; left in place it would block inviting them again.
      await prisma.workspaceInvite.delete({ where: { id: invite.id } });
      refuse("The invite email couldn't be sent, so nobody was invited. Try again in a minute.", 502);
    }
    return NextResponse.json({ invited: body.email, logged: emailMode() === "log" });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

/** Cancels a pending invite: taking access away is one click, no step-up. */
export async function DELETE(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const ws = await requireWorkspaceRole(user.id, "ADMIN");
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const { count } = await prisma.workspaceInvite.updateMany({
      where: { id, workspaceId: ws.id, acceptedAt: null, cancelledAt: null },
      data: { cancelledAt: new Date() },
    });
    if (!count) return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    return NextResponse.json({ cancelled: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
