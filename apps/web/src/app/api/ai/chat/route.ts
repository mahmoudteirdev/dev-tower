import { streamDevTowerCopilot, type CopilotContextProject } from "@dev-tower/ai";
import type { UIMessage } from "ai";
import { NextResponse } from "next/server";
import { isAiProvider, knownSecretsFor, resolveAiKey, type CopilotMetadata } from "@/lib/ai-keys";
import prisma from "@/lib/db";
import { visibleTo } from "@/lib/members";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let userId: string;
    if (authHeader?.startsWith("Bearer ")) {
      userId = (await verifyDeviceBearerToken(authHeader, "MOBILE")).userId;
    } else {
      userId = (await requireEnforcedSecurity(request.headers)).user.id;
    }

    const body = (await request.json()) as { messages: UIMessage[]; provider?: string };

    // Keys come only from the person's vault (or the server's .env), never from the request.
    const key = await resolveAiKey(userId, isAiProvider(body.provider) ? body.provider : undefined);
    if (!key) {
      return NextResponse.json({ error: "No model key yet. Add one in Settings → AI providers." }, { status: 400 });
    }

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

    const projects: CopilotContextProject[] = dbProjects.map((p) => {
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

    let streamed;
    try {
      streamed = await streamDevTowerCopilot(body.messages, { ...key, projects, knownSecrets: await knownSecretsFor(userId) });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Redaction check failed")) {
        return NextResponse.json({ error: err.message }, { status: 422 });
      }
      throw err;
    }
    const { result, report } = streamed;
    await prisma.aiRequest.create({ data: { userId, provider: key.provider, redacted: report.count } });

    const metadata: CopilotMetadata = { provider: key.provider, redacted: report.count, keys: [...new Set(report.keys)], sent: report.sentUserText };
    return result.toUIMessageStreamResponse({ messageMetadata: ({ part }) => (part.type === "start" ? metadata : undefined) });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
