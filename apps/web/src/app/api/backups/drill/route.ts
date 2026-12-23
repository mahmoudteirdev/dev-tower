import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { visibleTo } from "@/lib/members";
import { assertDrillable, startWork } from "@/lib/backups";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const DrillSchema = z.object({ runId: z.string().min(1), stepUp: z.unknown().optional() });

/** Restore drill into a scratch database. Checks the run first, so a bad request doesn't use up the proof. */
export async function POST(request: Request) {
  try {
    const { runId, stepUp } = DrillSchema.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    const running = await assertDrillable(user.id, runId);
    if (running) return NextResponse.json({ drillId: running });

    await requireStepUp(request.headers, "backup.drill", stepUp);
    const drill = await prisma.restoreDrill.create({ data: { runId, status: "RUNNING" } });
    await startWork({ kind: "drill", ids: [drill.id] });
    return NextResponse.json({ drillId: drill.id });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

/** Drill status for the dialog to poll. */
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const { user } = await requireEnforcedSecurity(request.headers);
    const drill = await prisma.restoreDrill.findFirst({
      where: { id, run: { job: { project: visibleTo(user.id) } } },
      select: { status: true, tables: true, rows: true, mismatches: true, error: true, source: true, target: true, safetyRunId: true },
    });
    if (!drill) return NextResponse.json({ error: "Drill not found" }, { status: 404 });
    return NextResponse.json(drill);
  } catch (err) {
    return securityErrorResponse(err);
  }
}
