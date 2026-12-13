import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { setCurrentWorkspace } from "@/lib/members";
import { BILLING_SELECT, billingState } from "@/lib/plans";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";

/** "New client workspace": Studio only. The creator owns it and the app switches to it. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(await request.json());
    const plan = billingState(await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: BILLING_SELECT }));
    if (!plan.limits.clientWorkspaces) {
      throw new SecurityGateError("Client workspaces come with Studio.", 409, "PLAN_LIMIT");
    }
    const ws = await prisma.workspace.create({
      data: { name, kind: "CLIENT", ownerId: user.id, members: { create: { userId: user.id, role: "OWNER" } } },
    });
    await setCurrentWorkspace(ws.id);
    return NextResponse.json({ id: ws.id });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
