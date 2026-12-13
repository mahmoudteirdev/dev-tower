import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { monthStart } from "@/lib/costs";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

const AddCostSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  /** Dollars per month, e.g. "19" or "19.50". */
  monthly: z.string().regex(/^\d{1,5}(\.\d{1,2})?$/),
  projectId: z.string().nullable(),
  /** First month it was paid: YYYY-MM. */
  since: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});

/** Adds a monthly cost the user typed in. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const body = AddCostSchema.parse(await request.json());
    const ws = await requireWorkspaceRole(user.id, "DEVELOPER", { write: true });
    if (body.projectId && !(await prisma.project.findFirst({ where: { id: body.projectId, workspaceId: ws.id } }))) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    const since = new Date(`${body.since}-01T00:00:00Z`);
    if (since > monthStart(new Date())) {
      return NextResponse.json({ error: "Pick this month or an earlier one." }, { status: 400 });
    }
    const item = await prisma.costItem.create({
      data: {
        workspaceId: ws.id,
        projectId: body.projectId,
        provider: body.provider,
        label: body.label,
        monthlyCents: Math.round(Number(body.monthly) * 100),
        since,
      },
    });
    return NextResponse.json({ id: item.id });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

/**
 * Removes a cost. One added this month is deleted (likely a typo); an older
 * one ends now, so the months it was paid keep counting it.
 */
export async function DELETE(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const ws = await requireWorkspaceRole(user.id, "DEVELOPER", { write: true });
    const item = await prisma.costItem.findFirst({ where: { id, workspaceId: ws.id, until: null } });
    if (!item) return NextResponse.json({ error: "Cost not found" }, { status: 404 });
    if (item.since >= monthStart(new Date())) await prisma.costItem.delete({ where: { id } });
    else await prisma.costItem.update({ where: { id }, data: { until: new Date() } });
    return NextResponse.json({ removed: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
