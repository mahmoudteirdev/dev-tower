import { encryptSecret, isSlowFormat, redactEnvValue, sha256Hex } from "@dev-tower/core";
import type { Prisma } from "@prisma/client";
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
      const envIds = new Map<string, string>();
      for (const name of new Set(body.envEntries.map((e) => e.environment))) {
        const env = await prisma.environment.upsert({
          where: { projectId_name: { projectId: project.id, name } },
          create: { projectId: project.id, name },
          update: {},
        });
        envIds.set(name, env.id);
      }
      const stored = await prisma.encryptedSecret.findMany({
        where: { environmentId: { in: [...envIds.values()] } },
        select: { id: true, environmentId: true, key: true, valueHash: true, encryptedVal: true },
      });
      const at = (environmentId: string, key: string) => `${environmentId} ${key}`;
      const before = new Map(stored.map((s) => [at(s.environmentId, s.key), s]));
      // A key listed twice in one file counts once, with its last value.
      const entries = new Map(body.envEntries.map((e) => [at(envIds.get(e.environment)!, e.key), e]));

      const added: Prisma.EncryptedSecretCreateManyInput[] = [];
      const updated: { id: string; encryptedVal: string; valueHash: string; redactedView: string }[] = [];
      // History: who changed which key, with fingerprints only.
      const history: Prisma.ProjectEventCreateManyInput[] = [];
      for (const [where, entry] of entries) {
        const old = before.get(where);
        const valueHash = sha256Hex(entry.value);
        const changed = old?.valueHash !== valueHash;
        // The same value is stored again only to move it to the format that opens fast.
        if (!changed && !isSlowFormat(old!.encryptedVal)) continue;
        const data = { encryptedVal: encryptSecret(entry.value, masterKey), valueHash, redactedView: redactEnvValue(entry.key, entry.value) };
        if (old) updated.push({ id: old.id, ...data });
        else added.push({ environmentId: envIds.get(entry.environment)!, key: entry.key, ...data });
        if (!changed) continue;
        history.push({
          projectId: project.id,
          actor,
          via,
          kind: "ENV",
          what: `${old ? "Changed" : "Added"} ${entry.key}`,
          environment: entry.environment,
          fingerprint: old ? `${fingerprint(old.valueHash)} → ${fingerprint(valueHash)}` : `new · ${fingerprint(valueHash)}`,
        });
      }
      // All or nothing: a value is never saved without its line in History.
      await prisma.$transaction([
        // One statement however many values changed: Prisma would send one each, and a transaction has 5 seconds.
        prisma.$executeRaw`
          update dt_encrypted_secret s
          set "encryptedVal" = v."encryptedVal", "valueHash" = v."valueHash", "redactedView" = v."redactedView", "updatedAt" = ${new Date()}
          from jsonb_to_recordset(${JSON.stringify(updated)}::jsonb) as v(id text, "encryptedVal" text, "valueHash" text, "redactedView" text)
          where s.id = v.id`,
        prisma.encryptedSecret.createMany({ data: added }),
        prisma.projectEvent.createMany({ data: history }),
      ]);
    }

    // A scan can open a leak or a shared host: tell paired phones once the response is sent.
    after(() => pushNewAlerts(ws.id).catch((err) => console.error("[dev-tower] push failed", err instanceof Error ? err.message : err)));
    return NextResponse.json({ project });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
