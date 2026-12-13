import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/access";
import { backupTargets, drillDatabaseUrl } from "@/lib/backups";
import prisma from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { choiceFor, keysToRevoke, loadShutdownProject, shutdownItems, type Choice } from "@/lib/shutdown";
import { fingerprint, formatWhen } from "@/lib/workspace";
import { ShutDown, type FinalRun } from "./ShutDown";

function utc(d: Date) {
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export default async function ShutDownPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user } = await requireAccess();
  const p = await loadShutdownProject(user.id, slug);
  if (!p) notFound();

  const s = p.shutdown;
  const saved = (s?.choices ?? {}) as Record<string, Choice>;
  const items = shutdownItems(p);
  const now = new Date();
  const [targets, runs] = await Promise.all([
    p.archivedAt ? Promise.resolve([]) : backupTargets(user.id, p.id),
    prisma.backupRun.findMany({
      where: { id: { in: s?.backupRunIds ?? [] } },
      include: { job: { include: { resource: true } }, drills: { where: { target: "scratch" }, orderBy: { startedAt: "desc" }, take: 1 } },
    }),
  ]);
  const finalRuns: FinalRun[] = runs.map((r) => {
    const drill = r.drills[0];
    return {
      id: r.id,
      number: r.number,
      database: r.job.resource.name,
      status: r.status,
      dump: r.bytes ? `${formatBytes(r.bytes)} · sha256:${fingerprint(r.plaintextSha256!)}` : null,
      error: r.error,
      drill: drill ? { status: drill.status, rows: drill.rows, error: drill.error } : null,
    };
  });

  return (
    <ShutDown
      slug={p.slug}
      name={p.name}
      step={s?.step ?? 1}
      archived={p.archivedAt ? utc(p.archivedAt) : null}
      scheduledFor={s?.scheduledFor ? utc(s.scheduledFor) : null}
      savingsCents={p.costItems.reduce((n, c) => n + c.monthlyCents, 0)}
      idle={`Last scan ${formatWhen(p.updatedAt, now)}`}
      items={items.map((i) => ({ ...i, choice: choiceFor(i, saved) }))}
      databases={[...new Set(targets.map((t) => t.resource.name))]}
      finalRuns={finalRuns}
      canDrill={!!drillDatabaseUrl()}
      keepFor={s?.keepFor ?? "1 year"}
      keys={keysToRevoke(p, items, saved)}
      revoked={s?.revoked ?? []}
    />
  );
}
