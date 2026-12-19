import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { visibleTo } from "@/lib/members";
import { securityErrorResponse, verifyDeviceBearerToken } from "@/lib/security-gate";

const AllowSchema = z.object({
  repoPath: z.string().min(1).max(500),
  file: z.string().min(1).max(300),
  line: z.number().int().min(1),
  rule: z.string().min(1).max(80),
  reason: z.string().trim().min(3, "Give a reason of at least 3 characters.").max(200),
});

const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** `dt guard allow`: records a skipped finding in the History of the project scanned from this repo. */
export async function POST(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "CLI");
    const body = AllowSchema.parse(await request.json());
    const projects = await prisma.project.findMany({
      where: { ...visibleTo(token.userId, "DEVELOPER"), archivedAt: null, localPath: { not: null } },
      select: { id: true, slug: true, localPath: true },
    });
    const project = projects.find((p) => norm(p.localPath!) === norm(body.repoPath));
    if (!project) return NextResponse.json({ recorded: false });
    await prisma.projectEvent.create({
      data: {
        projectId: project.id,
        actor: token.user.name,
        via: `dt CLI · ${token.label}`,
        kind: "SECURITY",
        what: `dt guard allowed ${body.file}:${body.line} (${body.rule}): ${body.reason}`,
      },
    });
    return NextResponse.json({ recorded: true, project: project.slug });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
