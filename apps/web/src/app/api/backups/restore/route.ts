import { after, NextResponse } from "next/server";
import { z } from "zod";
import { assertRestorable, executeProductionRestore } from "@/lib/backups";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const Body = z.object({ runId: z.string().min(1), confirm: z.string(), stepUp: z.unknown().optional() });

/** Restore a backup over the live database: type the project's name, then step-up. Polled through /api/backups/drill. */
export async function POST(request: Request) {
  try {
    const { runId, confirm, stepUp } = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    // Every check before step-up, so a mistake doesn't use up the proof.
    const name = await assertRestorable(user.id, runId);
    if (confirm.trim() !== name) throw new SecurityGateError(`Type ${name} to confirm.`, 400, "CONFIRM_MISMATCH");

    const { method } = await requireStepUp(request.headers, "backup.restore_production", stepUp);
    const drill = await prisma.restoreDrill.create({ data: { runId, status: "RUNNING", target: "production" } });
    const run = await prisma.backupRun.findUniqueOrThrow({ where: { id: runId }, select: { number: true, job: { select: { projectId: true } } } });
    await prisma.projectEvent.create({
      data: {
        projectId: run.job.projectId,
        actor: user.name,
        via: `web · ${method === "passkey" ? "Passkey" : "code"}`,
        kind: "BACKUP",
        what: `Started restoring production from backup #${run.number}`,
      },
    });
    after(() => executeProductionRestore(drill.id));
    return NextResponse.json({ drillId: drill.id });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
