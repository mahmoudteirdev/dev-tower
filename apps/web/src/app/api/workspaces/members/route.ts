import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { securityEmail } from "@/lib/devices";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** Removes someone from the current workspace now. Admins only; the owner can't be removed. */
export async function DELETE(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const ws = await requireWorkspaceRole(user.id, "ADMIN");
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const member = await prisma.workspaceMember.findFirst({ where: { id, workspaceId: ws.id }, include: { user: { select: { email: true } } } });
    if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });
    if (member.role === "OWNER") return NextResponse.json({ error: "The owner can't be removed." }, { status: 409 });
    await prisma.workspaceMember.delete({ where: { id: member.id } });
    securityEmail(member.user.email, `You were removed from ${ws.name}`, `${user.name} removed you from the workspace ${ws.name} on Dev Tower. You can't open its projects any more. Your account and your own workspaces didn't change.`);
    return NextResponse.json({ removed: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
