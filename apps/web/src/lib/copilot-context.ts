import "server-only";

import type { CopilotContextProject } from "@dev-tower/ai";
import prisma from "./db";
import { visibleTo } from "./members";

/** What Copilot may look at: projects the person develops on (env key names included, never values). */
export async function copilotProjects(userId: string): Promise<CopilotContextProject[]> {
  // Developers and up: Copilot context includes env key names, which client viewers never see.
  const dbProjects = await prisma.project.findMany({
    where: { ...visibleTo(userId, "DEVELOPER"), archivedAt: null },
    include: {
      resourceLinks: { include: { resource: true } },
      backupJobs: {
        include: { snapshots: { orderBy: { createdAt: "desc" }, take: 1 } },
      },
    },
  });

  return dbProjects.map((p) => {
    const latestSnap = p.backupJobs[0]?.snapshots[0];
    return {
      id: p.id,
      name: p.name,
      framework: p.framework,
      hostingPlatform: p.hostingPlatform,
      envIgnoredInGit: p.envIgnoredInGit,
      resources: p.resourceLinks.map((l) => ({
        kind: l.resource.kind,
        provider: l.resource.provider,
        host: l.resource.host,
        databaseName: l.resource.databaseName,
        envKey: l.envKey,
      })),
      latestBackup: latestSnap
        ? {
            status: latestSnap.status,
            target: latestSnap.target,
            createdAt: latestSnap.createdAt.toISOString(),
            verified: latestSnap.status === "VERIFIED",
          }
        : null,
    };
  });
}
