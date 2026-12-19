import { encryptSecret, redactEnvValue, sha256Hex } from "@dev-tower/core";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { atLeast, loadMemberships, readOnlyReason, visibleTo } from "@/lib/members";
import { billingState } from "@/lib/plans";
import { pushNewAlerts } from "@/lib/push";
import { fingerprint } from "@/lib/workspace";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

const UpsertProjectSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  /** Which workspace to scan into (`dt scan --workspace`); Personal when left out. */
  workspaceId: z.string().optional(),
  localPath: z.string().optional(),
  framework: z.string().nullable().optional(),
  hostingPlatform: z.string().default("unknown"),
  vercelProjectId: z.string().optional(),
  envIgnoredInGit: z.boolean().default(true),
  resources: z
    .array(
      z.object({
        kind: z.string(),
        provider: z.string(),
        host: z.string(),
        databaseName: z.string().nullable().optional(),
        safeEndpoint: z.string(),
        envKey: z.string(),
      }),
    )
    .default([]),
  envEntries: z
    .array(
      z.object({
        environment: z.string().default("local"),
        key: z.string().min(1),
        value: z.string(),
      }),
    )
    .default([]),
});

const VIA: Record<string, string> = { CLI: "dt CLI", MCP: "MCP", MOBILE: "mobile" };

/**
 * Who is calling: the dt CLI or a signed-in web session. MCP tokens are
 * read-only and go through /api/mcp, so they can't read or write here.
 */
async function resolveCaller(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = await verifyDeviceBearerToken(authHeader, "CLI");
    return { userId: token.userId, actor: token.user.name, via: `${VIA[token.kind] ?? token.kind} · ${token.label}` };
  }
  const { user } = await requireEnforcedSecurity(request.headers);
  return { userId: user.id, actor: user.name, via: "web" };
}

export async function GET(request: Request) {
  try {
    const { userId } = await resolveCaller(request);
    // Includes env key names, which client viewers never see.
    const projects = await prisma.project.findMany({
      where: { ...visibleTo(userId, "DEVELOPER"), archivedAt: null },
      include: {
        resourceLinks: { include: { resource: true } },
        environments: {
          include: {
            secrets: {
              select: {
                id: true,
                key: true,
                valueHash: true,
                redactedView: true,
                updatedAt: true,
              },
            },
          },
        },
        backupJobs: {
          include: {
            snapshots: {
              orderBy: { createdAt: "desc" },
              take: 5,
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({ projects });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { userId, actor, via } = await resolveCaller(request);
    const body = UpsertProjectSchema.parse(await request.json());
    const masterKey = process.env.VAULT_MASTER_KEY;
    if (!masterKey && body.envEntries.length > 0) {
      return NextResponse.json(
        { error: "VAULT_MASTER_KEY is not configured on the server." },
        { status: 500 },
      );
    }

    const memberships = await loadMemberships(userId);
    const m = body.workspaceId ? memberships.find((r) => r.workspaceId === body.workspaceId) : memberships[0];
    if (!m) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    if (!atLeast(m.role, "DEVELOPER")) {
      return NextResponse.json({ error: `Client viewers can't scan into ${m.workspace.name}.` }, { status: 403 });
    }
    const ws = m.workspace;
    const existing = await prisma.project.findUnique({ where: { workspaceId_slug: { workspaceId: ws.id, slug: body.slug } } });
    if (existing) {
      const reason = await readOnlyReason(ws, existing.id);
      if (reason) return NextResponse.json({ error: reason, code: "READ_ONLY" }, { status: 409 });
    } else {
      const plan = billingState(ws.owner);
      if (ws.kind === "CLIENT" && !plan.limits.clientWorkspaces) {
        return NextResponse.json({ error: "Client workspaces need Studio.", code: "PLAN_LIMIT" }, { status: 409 });
      }
      const limit = plan.limits.projects;
      const count = limit ? await prisma.project.count({ where: { workspace: { ownerId: ws.ownerId, kind: "PERSONAL" }, archivedAt: null } }) : 0;
      if (limit && count >= limit) {
        return NextResponse.json({ error: `${plan.name} includes ${limit} projects. Upgrade to add more.`, code: "PLAN_LIMIT" }, { status: 409 });
      }
    }

    const project = await prisma.project.upsert({
      where: { workspaceId_slug: { workspaceId: ws.id, slug: body.slug } },
      create: {
        workspaceId: ws.id,
        name: body.name,
        slug: body.slug,
        localPath: body.localPath,
        framework: body.framework ?? null,
        hostingPlatform: body.hostingPlatform,
        vercelProjectId: body.vercelProjectId,
        envIgnoredInGit: body.envIgnoredInGit,
      },
      update: {
        name: body.name,
        localPath: body.localPath,
        framework: body.framework ?? null,
        hostingPlatform: body.hostingPlatform,
        vercelProjectId: body.vercelProjectId,
        envIgnoredInGit: body.envIgnoredInGit,
      },
    });

    for (const res of body.resources) {
      const resource = await prisma.infraResource.upsert({
        where: {
          provider_host_databaseName: {
            provider: res.provider,
            host: res.host,
            databaseName: res.databaseName ?? "",
          },
        },
        create: {
          kind: res.kind,
          provider: res.provider,
          name: `${res.provider} (${res.host})`,
          host: res.host,
          databaseName: res.databaseName ?? "",
          safeEndpoint: res.safeEndpoint,
        },
        update: {
          safeEndpoint: res.safeEndpoint,
        },
      });

      await prisma.projectResourceLink.upsert({
        where: {
          projectId_resourceId_envKey: {
            projectId: project.id,
            resourceId: resource.id,
            envKey: res.envKey,
          },
        },
        create: {
          projectId: project.id,
          resourceId: resource.id,
          envKey: res.envKey,
        },
        update: {},
      });
    }

    if (masterKey && body.envEntries.length > 0) {
      const envCache = new Map<string, string>();
      for (const entry of body.envEntries) {
        let envId = envCache.get(entry.environment);
        if (!envId) {
          const env = await prisma.environment.upsert({
            where: { projectId_name: { projectId: project.id, name: entry.environment } },
            create: { projectId: project.id, name: entry.environment },
            update: {},
          });
          envId = env.id;
          envCache.set(entry.environment, envId);
        }

        const where = { environmentId_key: { environmentId: envId, key: entry.key } };
        const valueHash = sha256Hex(entry.value);
        const before = await prisma.encryptedSecret.findUnique({ where, select: { valueHash: true } });
        if (before?.valueHash === valueHash) continue;

        await prisma.encryptedSecret.upsert({
          where,
          create: {
            environmentId: envId,
            key: entry.key,
            encryptedVal: encryptSecret(entry.value, masterKey),
            valueHash,
            redactedView: redactEnvValue(entry.key, entry.value),
          },
          update: {
            encryptedVal: encryptSecret(entry.value, masterKey),
            valueHash,
            redactedView: redactEnvValue(entry.key, entry.value),
          },
        });

        // History: who changed which key, with fingerprints only.
        await prisma.projectEvent.create({
          data: {
            projectId: project.id,
            actor,
            via,
            kind: "ENV",
            what: `${before ? "Changed" : "Added"} ${entry.key}`,
            environment: entry.environment,
            fingerprint: before ? `${fingerprint(before.valueHash)} → ${fingerprint(valueHash)}` : `new · ${fingerprint(valueHash)}`,
          },
        });
      }
    }

    // A scan can open a leak or a shared host: tell paired phones once the response is sent.
    after(() => pushNewAlerts(ws.id).catch((err) => console.error("[dev-tower] push failed", err instanceof Error ? err.message : err)));
    return NextResponse.json({ project });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
