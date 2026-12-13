import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { atLeast, loadMemberships, requireProject, setCurrentWorkspace } from "@/lib/members";
import { billingState } from "@/lib/plans";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const Body = z.object({ projectId: z.string().min(1), workspaceId: z.string().min(1), stepUp: z.unknown().optional() });

function refuse(message: string, status = 409): never {
  throw new SecurityGateError(message, status, "MOVE_REFUSED");
}

/** Moves a project (vault, backups, history and costs with it) to another workspace. Admin on both sides, then step-up. */
export async function POST(request: Request) {
  try {
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    const { project } = await requireProject(user.id, { id: body.projectId, archivedAt: null }, "ADMIN");
    const target = (await loadMemberships(user.id)).find((m) => m.workspaceId === body.workspaceId);
    if (!target || target.workspaceId === project.workspaceId) refuse("Workspace not found.", 404);
    if (!atLeast(target.role, "ADMIN")) refuse(`Only admins can move projects into ${target.workspace.name}.`, 403);
    const ws = target.workspace;
    if (await prisma.project.findUnique({ where: { workspaceId_slug: { workspaceId: ws.id, slug: project.slug } } })) {
      refuse(`${ws.name} already has a project called ${project.slug}.`);
    }
    const plan = billingState(ws.owner);
    if (ws.kind === "CLIENT" && !plan.limits.clientWorkspaces) refuse("Client workspaces need Studio.");
    if (ws.kind === "PERSONAL" && plan.limits.projects && ws.ownerId !== project.workspace.ownerId) {
      const count = await prisma.project.count({ where: { workspaceId: ws.id, archivedAt: null } });
      if (count >= plan.limits.projects) refuse(`${plan.name} includes ${plan.limits.projects} projects.`);
    }

    // Checks first, so a refused move doesn't use up the proof.
    await requireStepUp(request.headers, "project.move", body.stepUp);

    await prisma.$transaction([
      // Raw SQL so updatedAt, shown as the last scan time, stays put.
      prisma.$executeRaw`update dt_project set "workspaceId" = ${ws.id} where id = ${project.id}`,
      prisma.costItem.updateMany({ where: { projectId: project.id }, data: { workspaceId: ws.id } }),
      prisma.projectEvent.create({
        data: { projectId: project.id, actor: user.name, via: "web", kind: "SECURITY", what: `Moved from ${project.workspace.name} to ${ws.name}` },
      }),
    ]);
    // Follow the project there.
    await setCurrentWorkspace(ws.id);
    return NextResponse.json({ slug: project.slug, workspace: ws.name });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
