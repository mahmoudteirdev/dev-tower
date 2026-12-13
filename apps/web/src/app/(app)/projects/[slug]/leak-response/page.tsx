import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { atLeast } from "@/lib/members";
import { consoleFor, openIncident } from "@/lib/leaks";
import { formatWhen } from "@/lib/workspace";
import { LeakResponse, type LeakKeyRow } from "./LeakResponse";

export default async function LeakResponsePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ start?: string }>;
}) {
  const { slug } = await params;
  const { workspace } = await requireWorkspace();
  // Client viewers never see key names.
  if (!atLeast(workspace.role, "DEVELOPER")) notFound();
  const project = await prisma.project.findFirst({ where: { slug, workspaceId: workspace.id, archivedAt: null } });
  if (!project) notFound();

  // Start a response unless the last one is closed and nothing new was flagged since.
  const latest = await prisma.leakIncident.findFirst({ where: { projectId: project.id }, orderBy: { openedAt: "desc" }, include: { keys: true } });
  const start = !latest || latest.status === "OPEN" || !project.envIgnoredInGit || (await searchParams).start === "1";
  const incident = start ? await openIncident(project.id) : latest;

  const secrets = await prisma.encryptedSecret.findMany({
    where: { environment: { projectId: project.id, name: { in: ["local", "preview", "production"] } } },
    select: { key: true, redactedView: true, valueHash: true, environment: { select: { name: true } } },
  });
  const now = new Date();
  const keys: LeakKeyRow[] = incident.keys
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((k) => {
      const mine = secrets.filter((s) => s.key === k.key);
      // Environments that hold the same value get one new value together.
      const groups = new Map<string, string[]>();
      for (const s of mine) groups.set(s.valueHash, [...(groups.get(s.valueHash) ?? []), s.environment.name]);
      return {
        key: k.key,
        state: k.state as LeakKeyRow["state"],
        console: consoleFor(k.key, mine[0]?.redactedView ?? ""),
        envs: mine.map((s) => s.environment.name),
        groups: [...groups.values()],
        check: k.check,
      };
    });

  return (
    <LeakResponse
      slug={project.slug}
      name={project.name}
      flagged={!project.envIgnoredInGit}
      repo={project.repoUrl}
      scanned={formatWhen(project.updatedAt, now)}
      opened={incident.openedAt.toISOString().slice(0, 10)}
      resolved={incident.resolvedAt ? formatWhen(incident.resolvedAt, now) : null}
      keys={keys}
    />
  );
}
