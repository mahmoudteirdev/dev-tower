import { sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { setCurrentWorkspace } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** Joins the workspace an invite is for. Only the invited email, only after Passkey + 2FA. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { token } = z.object({ token: z.string().min(20).max(100) }).parse(await request.json());
    const invite = await prisma.workspaceInvite.findUnique({ where: { tokenHash: sha256Hex(token) } });
    if (!invite || invite.acceptedAt || invite.cancelledAt || invite.expiresAt <= new Date()) {
      return NextResponse.json({ error: "This invite isn't valid any more. Ask for a new one." }, { status: 410 });
    }
    if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: `This invite is for ${invite.email}.` }, { status: 403 });
    }
    // Claim it first, so the same link can't be used twice.
    const { count } = await prisma.workspaceInvite.updateMany({ where: { id: invite.id, acceptedAt: null }, data: { acceptedAt: new Date() } });
    if (!count) return NextResponse.json({ error: "This invite was already used." }, { status: 410 });
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId: user.id } },
      create: { workspaceId: invite.workspaceId, userId: user.id, role: invite.role },
      update: {},
    });
    await setCurrentWorkspace(invite.workspaceId);
    return NextResponse.json({ workspaceId: invite.workspaceId });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
