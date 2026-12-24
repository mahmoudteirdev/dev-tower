import { requireWorkspace } from "@/lib/access";
import { atLeast } from "@/lib/members";
import prisma from "@/lib/db";
import { formatWhen, providerName } from "@/lib/workspace";
import { GraphView, type GraphDb, type GraphRow } from "./GraphView";

const DATA_KINDS = new Set(["database", "cache"]);

export default async function GraphPage({ searchParams }: { searchParams: Promise<{ host?: string }> }) {
  const { workspace } = await requireWorkspace();
  const { host } = await searchParams;
  const now = new Date();
  const [projects, runs] = await Promise.all([
    prisma.project.findMany({
      where: { workspaceId: workspace.id, archivedAt: null },
      orderBy: { name: "asc" },
      include: { resourceLinks: { include: { resource: true } } },
    }),
    // Newest finished run per database host, across projects.
    prisma.$queryRaw<{ host: string; status: string; startedAt: Date; drilled: boolean }[]>`
      SELECT DISTINCT ON (res."host") res."host", r."status", r."startedAt",
        EXISTS (SELECT 1 FROM "dt_restore_drill" d WHERE d."runId" = r."id" AND d."status" = 'PASSED') AS "drilled"
      FROM "dt_backup_run" r
      JOIN "dt_backup_job" j ON j."id" = r."jobId"
      JOIN "dt_project" p ON p."id" = j."projectId"
      JOIN "dt_infra_resource" res ON res."id" = j."resourceId"
      WHERE p."workspaceId" = ${workspace.id} AND r."status" <> 'RUNNING'
      ORDER BY res."host", r."startedAt" DESC`,
  ]);

  // Every data host with the projects, env keys and intent flags that point at it.
  const dbs = new Map<string, GraphDb & { intentFlags: boolean[] }>();
  for (const p of projects) {
    for (const l of p.resourceLinks) {
      const r = l.resource;
      if (!DATA_KINDS.has(r.kind)) continue;
      const db =
        dbs.get(r.host) ??
        {
          host: r.host,
          name: r.databaseName ? `${r.host.split(".")[0]} / ${r.databaseName}` : r.host.split(".")[0]!,
                    provider: providerName(r.provider),
          projects: [],
          keys: [],
          shared: false,
          intentional: false,
          backup: null,
          intentFlags: [],
        };
      if (!db.projects.some((x) => x.slug === p.slug)) db.projects.push({ name: p.name, slug: p.slug });
      // Client viewers never see key names.
      if (atLeast(workspace.role, "DEVELOPER") && !db.keys.includes(l.envKey)) db.keys.push(l.envKey);
      db.intentFlags.push(l.sharedIntentional);
      dbs.set(r.host, db);
    }
  }
  for (const db of dbs.values()) {
    const multi = db.projects.length > 1;
    db.intentional = multi && db.intentFlags.every(Boolean);
    db.shared = multi && !db.intentional;
    const run = runs.find((x) => x.host === db.host);
    db.backup = run
      ? `${formatWhen(run.startedAt, now)}, ${run.status === "FAILED" ? "failed" : run.drilled ? "verified" : "not drilled"}`
      : null;
  }

  const rows: GraphRow[] = projects.map((p) => {
    const hosting = p.resourceLinks.find((l) => l.resource.kind === "hosting")?.resource;
    const dataHosts = [...new Set(p.resourceLinks.filter((l) => DATA_KINDS.has(l.resource.kind)).map((l) => l.resource.host))];
    return {
      name: p.name,
      slug: p.slug,
      hostKind: p.hostingPlatform === "unknown" ? "Hosting" : providerName(p.hostingPlatform),
      host: hosting?.host ?? (p.productionUrl ? new URL(p.productionUrl).host : null),
      dbs: dataHosts,
      services: [
        ...new Set(
          p.resourceLinks
            .filter((l) => !DATA_KINDS.has(l.resource.kind) && l.resource.kind !== "hosting")
            .map((l) => providerName(l.resource.provider)),
        ),
      ],
      leak: !p.envIgnoredInGit,
    };
  });

  return (
    <GraphView
      rows={rows}
      dbs={Object.fromEntries([...dbs].map(([k, db]) => [k, { ...db, intentFlags: undefined }]))}
      initial={host && dbs.has(host) ? host : null}
    />
  );
}
