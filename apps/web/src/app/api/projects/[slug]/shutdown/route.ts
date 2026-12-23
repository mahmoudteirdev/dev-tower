import { after, NextResponse } from "next/server";
import { z } from "zod";
import { assertDrillable, backupTargets, createBackupRuns, executeBackupRun, executeDrill, withHeartbeat } from "@/lib/backups";
import prisma from "@/lib/db";
import { currentWorkspace, requireProject } from "@/lib/members";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { choiceFor, keysToRevoke, loadShutdownProject, shutdownItems, type Choice } from "@/lib/shutdown";
import { requireStepUp } from "@/lib/step-up";

const DELAY_MS = 24 * 3600_000;
const KEEP_FOR = ["1 year", "3 years", "Forever"] as const;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("review"), choices: z.record(z.string(), z.enum(["DELETE", "KEEP", "ARCHIVE"])) }),
  z.object({ action: z.literal("back"), step: z.number().int().min(1).max(3) }),
  z.object({ action: z.literal("backup"), keepFor: z.enum(KEEP_FOR), stepUp: z.unknown().optional() }),
  z.object({ action: z.literal("backup-done") }),
  z.object({ action: z.literal("keys"), revoked: z.array(z.string()) }),
  z.object({ action: z.literal("schedule"), confirm: z.string(), stepUp: z.unknown().optional() }),
  z.object({ action: z.literal("cancel") }),
]);

function refuse(message: string, status = 409): never {
  throw new SecurityGateError(message, status, "SHUTDOWN_REFUSED");
}

/** Final backup, then a restore drill of it. Runs after the response. */
async function backupAndDrill(userId: string, runIds: string[]) {
  for (const runId of runIds) {
    await executeBackupRun(runId);
    const run = await prisma.backupRun.findUnique({ where: { id: runId }, select: { status: true } });
    if (run?.status !== "OK" && run?.status !== "PARTIAL") continue;
    try {
      if (await assertDrillable(userId, runId)) continue;
      const drill = await prisma.restoreDrill.create({ data: { runId, status: "RUNNING" } });
      await executeDrill(drill.id);
    } catch (err) {
      console.error(`[dev-tower] final backup drill didn't start: ${err instanceof Error ? err.message : err}`);
    }
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    const ws = await currentWorkspace(user.id);
    await requireProject(user.id, { slug, workspaceId: ws.id }, "ADMIN");
    const p = await loadShutdownProject(ws.id, slug);
    if (!p) refuse("Project not found.", 404);
    if (p.archivedAt) refuse("This project is already archived.");
    const s = p.shutdown ?? (await prisma.shutdown.create({ data: { projectId: p.id } }));
    const saved = s.choices as Record<string, Choice>;
    const event = (what: string, via = "web") =>
      prisma.projectEvent.create({ data: { projectId: p.id, actor: user.name, via, kind: "SECURITY", what } });
    if (s.scheduledFor && body.action !== "cancel") refuse("Deletes are scheduled. Cancel them to change anything.");

    switch (body.action) {
      case "review": {
        const items = shutdownItems(p);
        const choices = Object.fromEntries(items.map((i) => [i.id, choiceFor(i, body.choices)]));
        await prisma.shutdown.update({ where: { id: s.id }, data: { choices, step: 2 } });
        return NextResponse.json({ step: 2 });
      }
      case "back": {
        if (body.step >= s.step) refuse("You can only go back.");
        // Back to review: the final backup is taken again afterwards, so it's never stale.
        await prisma.shutdown.update({ where: { id: s.id }, data: { step: body.step, ...(body.step === 1 && { backupRunIds: [] }) } });
        return NextResponse.json({ step: body.step });
      }
      case "backup": {
        if (s.step !== 2) refuse("Review the resources first.");
        if ((await backupTargets(ws.id, p.id)).length === 0) {
          // Nothing to dump: the step is done.
          await prisma.shutdown.update({ where: { id: s.id }, data: { step: 3, keepFor: body.keepFor, backupRunIds: [] } });
          return NextResponse.json({ step: 3 });
        }
        const { method } = await requireStepUp(request.headers, "project.final_backup", body.stepUp);
        const { runIds, newRunIds } = await createBackupRuns(ws, { projectId: p.id, final: true });
        await prisma.shutdown.update({ where: { id: s.id }, data: { keepFor: body.keepFor, backupRunIds: runIds } });
        await event("Shut down: started the final backup", `web · ${method === "passkey" ? "Passkey" : "code"}`);
        after(() => withHeartbeat(newRunIds, () => backupAndDrill(user.id, newRunIds)));
        return NextResponse.json({ runIds });
      }
      case "backup-done": {
        if (s.step !== 2) refuse("Run the final backup first.");
        if ((await backupTargets(ws.id, p.id)).length > 0) {
          const runs = await prisma.backupRun.findMany({
            where: { id: { in: s.backupRunIds } },
            include: { drills: { where: { status: "PASSED", target: "scratch" } } },
          });
          if (runs.length === 0 || runs.some((r) => (r.status !== "OK" && r.status !== "PARTIAL") || r.drills.length === 0)) {
            refuse("Continue only after the final backup restores and its row counts match.");
          }
        }
        await prisma.shutdown.update({ where: { id: s.id }, data: { step: 3 } });
        return NextResponse.json({ step: 3 });
      }
      case "keys": {
        if (s.step !== 3) refuse("Finish the final backup first.");
        const required = keysToRevoke(p, shutdownItems(p), saved).filter((k) => !k.keptWith);
        const left = required.filter((k) => !body.revoked.includes(k.key));
        if (left.length) refuse(`${left.length} ${left.length === 1 ? "key is" : "keys are"} still alive.`);
        await prisma.shutdown.update({ where: { id: s.id }, data: { revoked: required.map((k) => k.key), step: 4 } });
        await event(`Shut down: ${required.length} provider ${required.length === 1 ? "key" : "keys"} marked revoked`);
        return NextResponse.json({ step: 4 });
      }
      case "schedule": {
        if (s.step !== 4) refuse("Revoke the keys first.");
        if (body.confirm.trim() !== p.name) refuse(`Type ${p.name} to confirm.`, 400);
        const { method } = await requireStepUp(request.headers, "project.shutdown", body.stepUp);
        const scheduledFor = new Date(Date.now() + DELAY_MS);
        await prisma.shutdown.update({ where: { id: s.id }, data: { scheduledFor } });
        await event(`Shut down scheduled for ${scheduledFor.toISOString().slice(0, 16).replace("T", " ")} UTC`, `web · ${method === "passkey" ? "Passkey" : "code"}`);
        return NextResponse.json({ scheduledFor });
      }
      case "cancel": {
        if (!s.scheduledFor) refuse("Nothing is scheduled.");
        await prisma.shutdown.update({ where: { id: s.id }, data: { scheduledFor: null } });
        await event("Shut down cancelled: the project stays as it is");
        return NextResponse.json({ ok: true });
      }
    }
  } catch (err) {
    return securityErrorResponse(err);
  }
}
