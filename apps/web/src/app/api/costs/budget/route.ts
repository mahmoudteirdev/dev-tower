import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** Monthly budget in whole dollars; null turns the budget alert off. */
export async function PUT(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { budget } = z.object({ budget: z.number().int().min(1).max(99_999).nullable() }).parse(await request.json());
    const ws = await requireWorkspaceRole(user.id, "ADMIN");
    await prisma.workspace.update({ where: { id: ws.id }, data: { costBudgetCents: budget === null ? null : budget * 100 } });
    return NextResponse.json({ budget });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
