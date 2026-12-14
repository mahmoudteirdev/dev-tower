import "server-only";

import { redactTextForAI, sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import prisma from "./db";
import { visibleTo } from "./members";
import { verifyDeviceBearerToken } from "./security-gate";

export const MCP_SCOPES = [
  { id: "topology:read", help: "Projects, hosts, services" },
  { id: "db.links:read", help: "Which project uses which DB" },
  { id: "env.keys:read", help: "Key names and drift, no values" },
  { id: "backups:read", help: "Runs, hashes, status" },
] as const;
export type McpScope = (typeof MCP_SCOPES)[number]["id"];
export const MCP_EXPIRY_DAYS = [7, 30, 90] as const;
export const MCP_AUDIT_DAYS = 90;

type Args = Record<string, unknown>;
type ToolResult = { data: unknown; summary: string } | { notFound: string };

interface McpTool {
  name: string;
  scope: McpScope;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, { type: "string"; description: string }>; required?: string[] };
  run: (userId: string, args: Args) => Promise<ToolResult>;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** A project the person can see with at least `need`, by slug. Personal workspace first when slugs repeat. */
async function findProject(userId: string, slug: string, need: "VIEWER" | "DEVELOPER") {
  return prisma.project.findFirst({
    where: { ...visibleTo(userId, need), slug, archivedAt: null },
    orderBy: { workspace: { kind: "desc" } },
    select: { id: true, name: true, slug: true, workspace: { select: { name: true } } },
  });
}

export const MCP_TOOLS: McpTool[] = [
  {
    name: "topology_get",
    scope: "topology:read",
    description: "Lists your projects with their hosting and the databases, caches and services each one uses. Never returns credentials.",
    inputSchema: { type: "object", properties: {} },
    async run(userId) {
      const projects = await prisma.project.findMany({
        where: { ...visibleTo(userId), archivedAt: null },
        orderBy: { name: "asc" },
        select: {
          name: true,
          slug: true,
          framework: true,
          hostingPlatform: true,
          productionUrl: true,
          workspace: { select: { name: true } },
          resourceLinks: { select: { envKey: true, resource: { select: { id: true, kind: true, provider: true, host: true, databaseName: true } } } },
        },
      });
      const dbs = new Set(projects.flatMap((p) => p.resourceLinks.filter((l) => l.resource.kind === "database").map((l) => l.resource.id)));
      return {
        data: projects.map((p) => ({
          name: p.name,
          slug: p.slug,
          workspace: p.workspace.name,
          framework: p.framework,
          hosting: p.hostingPlatform,
          productionUrl: p.productionUrl,
          services: p.resourceLinks.map((l) => ({ kind: l.resource.kind, provider: l.resource.provider, host: l.resource.host, database: l.resource.databaseName })),
        })),
        summary: `${plural(projects.length, "project")}, ${plural(dbs.size, "database")}`,
      };
    },
  },
  {
    name: "db_links",
    scope: "db.links:read",
    description: "Shows which projects use which database or cache, optionally filtered by host (e.g. neon.tech). Never returns credentials.",
    inputSchema: { type: "object", properties: { host: { type: "string", description: "Part of a hostname to filter by" } } },
    async run(userId, args) {
      const host = str(args.host)?.toLowerCase();
      const links = await prisma.projectResourceLink.findMany({
        where: {
          project: { ...visibleTo(userId), archivedAt: null },
          resource: { kind: { in: ["database", "cache"] }, ...(host && { host: { contains: host, mode: "insensitive" } }) },
        },
        select: { envKey: true, project: { select: { name: true, slug: true } }, resource: { select: { id: true, kind: true, provider: true, host: true, databaseName: true } } },
      });
      const byResource = new Map<string, { kind: string; provider: string; host: string; database: string | null; projects: { project: string; envKey: string }[] }>();
      for (const l of links) {
        const r = byResource.get(l.resource.id) ?? { kind: l.resource.kind, provider: l.resource.provider, host: l.resource.host, database: l.resource.databaseName, projects: [] };
        r.projects.push({ project: l.project.slug, envKey: l.envKey });
        byResource.set(l.resource.id, r);
      }
      const projects = new Set(links.map((l) => l.project.slug));
      return { data: [...byResource.values()], summary: plural(projects.size, "project") };
    },
  },
  {
    name: "env_diff",
    scope: "env.keys:read",
    description: "Lists env key names per environment for one project and which keys are missing where. Key names only, never values.",
    inputSchema: { type: "object", properties: { project: { type: "string", description: "Project slug" } }, required: ["project"] },
    async run(userId, args) {
      const slug = str(args.project);
      // Key names are for developers and up; client viewers never see them.
      const project = slug ? await findProject(userId, slug, "DEVELOPER") : null;
      if (!project) return { notFound: `No project called "${slug ?? ""}" that you can see env keys for.` };
      const envs = await prisma.environment.findMany({ where: { projectId: project.id }, orderBy: { name: "asc" }, select: { name: true, secrets: { select: { key: true } } } });
      const keys = envs.map((e) => ({ name: e.name, keys: e.secrets.map((s) => s.key).sort() }));
      const all = [...new Set(keys.flatMap((e) => e.keys))].sort();
      const missing = keys.map((e) => ({ environment: e.name, missing: all.filter((k) => !e.keys.includes(k)) })).filter((e) => e.missing.length);
      return {
        data: { project: project.slug, workspace: project.workspace.name, environments: keys, missing },
        summary: `${plural(all.length, "key")}, ${missing.length ? `${plural(missing.reduce((n, e) => n + e.missing.length, 0), "gap")}` : "no drift"}`,
      };
    },
  },
  {
    name: "backup_status",
    scope: "backups:read",
    description: "Latest backup run per database: status, size, SHA-256 hash and where the encrypted copies went. Optionally for one project.",
    inputSchema: { type: "object", properties: { project: { type: "string", description: "Project slug (optional)" } } },
    async run(userId, args) {
      const slug = str(args.project);
      const project = slug ? await findProject(userId, slug, "VIEWER") : null;
      if (slug && !project) return { notFound: `No project called "${slug}" that you can see.` };
      const jobs = await prisma.backupJob.findMany({
        where: project ? { projectId: project.id } : { project: { ...visibleTo(userId), archivedAt: null } },
        select: {
          project: { select: { slug: true } },
          resource: { select: { provider: true, host: true, databaseName: true } },
          runs: {
            orderBy: { startedAt: "desc" },
            take: 1,
            select: { number: true, status: true, stage: true, error: true, startedAt: true, finishedAt: true, plaintextSha256: true, bytes: true, snapshots: { select: { target: true, status: true } } },
          },
        },
      });
      return {
        data: jobs.map((j) => {
          const run = j.runs[0];
          return {
            project: j.project.slug,
            database: `${j.resource.provider} · ${j.resource.host}${j.resource.databaseName ? `/${j.resource.databaseName}` : ""}`,
            latestRun: run
              ? {
                  number: run.number,
                  status: run.status,
                  startedAt: run.startedAt,
                  finishedAt: run.finishedAt,
                  bytes: run.bytes,
                  sha256: run.plaintextSha256,
                  copies: run.snapshots.map((s) => ({ target: s.target, status: s.status })),
                  ...(run.error && { failedAt: run.stage, error: redactTextForAI(run.error) }),
                }
              : null,
          };
        }),
        summary: "status, hashes",
      };
    },
  },
];

function appOrigin(request: Request) {
  return process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
}

/** Args as the audit log shows them: `project=shop-api`, with anything secret-shaped redacted. */
function auditArgs(args: Args) {
  return JSON.stringify(Object.fromEntries(Object.entries(args).map(([k, v]) => [k, typeof v === "string" ? redactTextForAI(v).slice(0, 200) : v])));
}

/**
 * Checks an MCP request's token. Unknown and revoked tokens get a plain 401;
 * an expired one is audited (the hub counts refused calls) and named in the error.
 */
export async function authenticateMcp(request: Request, toolName?: string, args: Args = {}) {
  const header = request.headers.get("authorization");
  const raw = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const token = raw ? await prisma.deviceToken.findUnique({ where: { tokenHash: sha256Hex(raw) } }) : null;
  const origin = appOrigin(request);
  if (!token || token.kind !== "MCP" || token.revokedAt) {
    return { error: NextResponse.json({ error: "token_invalid", message: `This Dev Tower token isn't valid. Create one at ${origin}/mcp.` }, { status: 401 }) };
  }
  const client = (request.headers.get("x-dt-client") || token.label).slice(0, 60);
  if (token.expiresAt && token.expiresAt < new Date()) {
    if (toolName) {
      await prisma.mcpAuditLog.create({ data: { userId: token.userId, tokenId: token.id, client, toolName, argsJson: auditArgs(args), result: "EXPIRED" } });
    }
    const day = token.expiresAt.toISOString().slice(0, 10);
    return {
      error: NextResponse.json(
        { error: "token_expired", message: `This Dev Tower token expired on ${day}. Ask the account owner to renew it at ${origin}/mcp.` },
        { status: 401 },
      ),
    };
  }
  // The shared check: the owner still has Passkey + 2FA; records lastUsedAt.
  await verifyDeviceBearerToken(header, "MCP");
  return { token, client, origin };
}

/** Runs one tool for a token, with the scope check and an audit row for every outcome. */
export async function callMcpTool(request: Request, toolName: string, args: Args) {
  const auth = await authenticateMcp(request, toolName, args);
  if ("error" in auth) return auth.error;
  const { token, client, origin } = auth;
  const tool = MCP_TOOLS.find((t) => t.name === toolName);
  const log = (result: string, summary = "") =>
    prisma.mcpAuditLog.create({ data: { userId: token.userId, tokenId: token.id, client, toolName, argsJson: auditArgs(args), result, summary } });

  if (!tool) {
    await log("NOT_FOUND");
    return NextResponse.json({ error: "unknown_tool", message: `There's no tool called ${toolName}.` }, { status: 404 });
  }
  if (!token.scopes.includes(tool.scope)) {
    await log("DENIED_SCOPE");
    return NextResponse.json(
      { error: "scope_denied", message: `This token doesn't have ${tool.scope}. Create a token with that scope at ${origin}/mcp.` },
      { status: 403 },
    );
  }
  try {
    const out = await tool.run(token.userId, args);
    if ("notFound" in out) {
      await log("NOT_FOUND");
      return NextResponse.json({ error: "not_found", message: out.notFound }, { status: 404 });
    }
    await log("OK", out.summary);
    return NextResponse.json({ data: out.data, summary: out.summary });
  } catch (err) {
    console.error("[mcp] tool failed:", toolName, err);
    await log("ERROR");
    return NextResponse.json({ error: "tool_failed", message: `${toolName} failed. Try again in a moment.` }, { status: 500 });
  }
}
