import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/**
 * Marks a host shared by several of the workspace's projects as intentional, or as a
 * problem again. Only the links that exist now are marked, so a project that
 * joins the host later makes it shared again.
 */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { host, intentional } = z.object({ host: z.string().min(1), intentional: z.boolean() }).parse(await request.json());
    const ws = await requireWorkspaceRole(user.id, "DEVELOPER", { write: true });
    const where = { project: { workspaceId: ws.id, archivedAt: null }, resource: { host, kind: { in: ["database", "cache"] } } };
    const projects = await prisma.projectResourceLink.findMany({ where, select: { projectId: true, project: { select: { name: true } } } });
    if (new Set(projects.map((p) => p.projectId)).size < 2) {
      return NextResponse.json({ error: "That host isn't shared by your projects." }, { status: 404 });
    }
    await prisma.projectResourceLink.updateMany({ where, data: { sharedIntentional: intentional } });
    const names = [...new Set(projects.map((p) => p.project.name))].sort();
    await prisma.projectEvent.createMany({
      data: [...new Set(projects.map((p) => p.projectId))].map((projectId) => ({
        projectId,
        actor: user.name,
        via: "web",
        kind: "SECURITY",
        what: intentional ? `Marked ${host} as shared on purpose (${names.join(", ")})` : `Marked ${host} as a shared-host problem again`,
        environment: "production",
      })),
    });
    return NextResponse.json({ intentional });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
