import "server-only";

import { encryptBackupBuffer } from "@dev-tower/backup";
import { decryptSecret } from "@dev-tower/core";
import prisma from "./db";

export const DELETE_GRACE_DAYS = 7;

/** The phrase typed to confirm deleting the account. */
export function deletePhrase(name: string) {
  return `delete ${name.trim().toLowerCase()}`;
}

function csv(rows: (string | number | null | undefined)[][]) {
  return rows.map((r) => r.map((c) => `"${String(c ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
}

/**
 * Everything in the workspaces the user owns, as JSON sealed like a backup:
 * with the Recovery Kit key (so the kit words open it without Dev Tower) and
 * the server's vault key. Secret values only when asked for (after step-up).
 */
export async function buildExport(userId: string, opts: { secrets: boolean; audit: boolean }) {
  const masterKey = process.env.VAULT_MASTER_KEY;
  if (!masterKey) throw new Error("VAULT_MASTER_KEY isn't set on the server.");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { recoveryKit: true } });
  if (!user.recoveryKit) return null;

  const workspaces = await prisma.workspace.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "asc" },
    include: {
      members: { include: { user: { select: { email: true } } } },
      costItems: { include: { project: { select: { slug: true } } } },
      projects: {
        orderBy: { name: "asc" },
        include: {
          resourceLinks: { include: { resource: true } },
          environments: { include: { secrets: true } },
          events: { orderBy: { createdAt: "asc" } },
        },
      },
    },
  });

  const data = {
    format: "dev-tower-export/1",
    exportedAt: new Date().toISOString(),
    account: { name: user.name, email: user.email },
    workspaces: workspaces.map((w) => ({
      name: w.name,
      kind: w.kind,
      members: w.members.map((m) => ({ email: m.user.email, role: m.role })),
      costs: w.costItems.map((c) => ({ provider: c.provider, label: c.label, monthlyCents: c.monthlyCents, project: c.project?.slug ?? null, since: c.since, until: c.until })),
      projects: w.projects.map((p) => ({
        name: p.name,
        slug: p.slug,
        framework: p.framework,
        hosting: p.hostingPlatform,
        productionUrl: p.productionUrl,
        repoUrl: p.repoUrl,
        archivedAt: p.archivedAt,
        resources: p.resourceLinks.map((l) => ({ kind: l.resource.kind, provider: l.resource.provider, host: l.resource.host, database: l.resource.databaseName, envKey: l.envKey })),
        envKeys: Object.fromEntries(p.environments.map((e) => [e.name, e.secrets.map((s) => s.key).sort()])),
        ...(opts.secrets && {
          secretValues: Object.fromEntries(p.environments.map((e) => [e.name, Object.fromEntries(e.secrets.map((s) => [s.key, decryptSecret(s.encryptedVal, masterKey)]))])),
        }),
        history: p.events.map((e) => ({ at: e.createdAt, who: e.actor, via: e.via, kind: e.kind, what: e.what, environment: e.environment, fingerprint: e.fingerprint })),
      })),
    })),
    ...(opts.audit && {
      audit: {
        securityEventsCsv: csv([
          ["at", "kind", "action", "method"],
          ...(await prisma.securityEvent.findMany({ where: { userId }, orderBy: { createdAt: "asc" } })).map((e) => [e.createdAt.toISOString(), e.kind, e.action, e.method]),
        ]),
        mcpCallsCsv: csv([
          ["at", "tool", "args (redacted)"],
          ...(await prisma.mcpAuditLog.findMany({ where: { userId }, orderBy: { createdAt: "asc" } })).map((e) => [e.createdAt.toISOString(), e.toolName, e.argsJson]),
        ]),
      },
    }),
  };

  const kit = { kitId: user.recoveryKit.kitId, publicKey: Buffer.from(user.recoveryKit.publicKey, "base64url") };
  const sealed = encryptBackupBuffer(Buffer.from(JSON.stringify(data, null, 2), "utf8"), masterKey, kit);
  return { buffer: sealed.buffer, kitId: kit.kitId, projects: workspaces.reduce((n, w) => n + w.projects.length, 0) };
}
