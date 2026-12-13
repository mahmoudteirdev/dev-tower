import {
  streamDevTowerCopilot,
  type AiProviderName,
  type CopilotContextProject,
} from "@dev-tower/ai";
import type { UIMessage } from "ai";
import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { visibleTo } from "@/lib/members";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

function resolveApiKey(provider: AiProviderName, customKey?: string): string {
  if (customKey?.trim()) return customKey.trim();
  switch (provider) {
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY || "";
    case "google":
      return process.env.GOOGLE_GENERATIVE_AI_API_KEY || "";
    case "openai":
      return process.env.OPENAI_API_KEY || "";
  }
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let userId: string;
    if (authHeader?.startsWith("Bearer ")) {
      userId = (await verifyDeviceBearerToken(authHeader, "MOBILE")).userId;
    } else {
      userId = (await requireEnforcedSecurity(request.headers)).user.id;
    }

    const body = (await request.json()) as {
      messages: UIMessage[];
      provider?: AiProviderName;
      modelId?: string;
      apiKey?: string;
    };

    const provider: AiProviderName = body.provider ?? "anthropic";
    const apiKey = resolveApiKey(provider, body.apiKey);
    if (!apiKey) {
      return NextResponse.json(
        { error: `Missing API key for provider "${provider}".` },
        { status: 400 },
      );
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

    const result = await streamDevTowerCopilot(body.messages, {
      provider,
      apiKey,
      modelId: body.modelId,
      projects,
    });

    return result.toUIMessageStreamResponse();
  } catch (err) {
    return securityErrorResponse(err);
  }
}
