import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { KeyStep, refuse, runKeyStep } from "@/lib/leak-steps";
import { currentWorkspace, requireProject } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const Body = z.union([KeyStep, z.object({ action: z.literal("close"), ignored: z.literal(true) })]);

/** One step of a leak response for one key, or closing the incident. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    // Not refused on a read-only project: stopping a leak always has to work.
    const ws = await currentWorkspace(user.id);
    const { project: found } = await requireProject(user.id, { slug, workspaceId: ws.id, archivedAt: null }, "DEVELOPER");
    const incident = await prisma.leakIncident.findFirst({
      where: { status: "OPEN", projectId: found.id },
      include: { keys: true, project: true },
    });
    if (!incident) refuse("No open leak response for this project.", 404);
    const { project } = incident;
    const event = (what: string, via = "web", fp?: string, environment?: string) =>
      prisma.projectEvent.create({ data: { projectId: project.id, actor: user.name, via, kind: "SECURITY", what, fingerprint: fp, environment } });

    if (body.action === "close") {
      const open = incident.keys.filter((k) => k.state !== "DEAD" && k.state !== "SKIPPED");
      if (open.length) refuse(`${open.length} ${open.length === 1 ? "key is" : "keys are"} not verified dead yet.`);
      await prisma.$transaction([
        // The leaked copies were kept only for testing; nothing needs them now.
        prisma.leakKey.updateMany({ where: { incidentId: incident.id }, data: { leakedVals: [] } }),
        prisma.leakIncident.update({ where: { id: incident.id }, data: { status: "RESOLVED", resolvedAt: new Date() } }),
        // The user confirmed .gitignore covers .env files; the next scan re-checks it.
        // Raw SQL so updatedAt, shown as the last scan time, stays put.
        prisma.$executeRaw`update dt_project set "envIgnoredInGit" = true where id = ${project.id}`,
      ]);
      const dead = incident.keys.filter((k) => k.state === "DEAD").length;
      await event(`Closed leak response: ${dead} ${dead === 1 ? "key" : "keys"} rotated and verified dead`);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      await runKeyStep(incident, body, {
        actor: user.name,
        via: "web",
        proveUpdate: async () => {
          const { method } = await requireStepUp(request.headers, "leak.update", body.action === "update" ? body.stepUp : undefined);
          return `web · ${method === "passkey" ? "Passkey" : "code"}`;
        },
      }),
    );
  } catch (err) {
    return securityErrorResponse(err);
  }
}
