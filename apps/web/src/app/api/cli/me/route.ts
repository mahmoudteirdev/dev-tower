import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { loadMemberships, ROLE_NAMES, type Role } from "@/lib/members";
import { securityErrorResponse, verifyDeviceBearerToken } from "@/lib/security-gate";

/** `dt whoami`: who this CLI token belongs to, and which workspaces `dt scan --workspace` can use. */
export async function GET(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "CLI");
    const memberships = await loadMemberships(token.userId);
    return NextResponse.json({
      user: { name: token.user.name, email: token.user.email },
      token: { label: token.label, expiresAt: token.expiresAt },
      workspaces: memberships.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: ROLE_NAMES[m.role as Role] })),
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

/** `dt logout`: the CLI revokes its own token, so it stops working everywhere at once. */
export async function DELETE(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "CLI");
    await prisma.deviceToken.update({ where: { id: token.id }, data: { revokedAt: new Date() } });
    return NextResponse.json({ revoked: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
