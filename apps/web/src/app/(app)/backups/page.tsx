import { Prisma } from "@prisma/client";
import Link from "next/link";
import { after } from "next/server";
import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { Alert, Badge, Strip, StripList } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import { drillDatabaseUrl, failInterrupted, pgToolsVersion, stillWorking } from "@/lib/backups";
import prisma from "@/lib/db";
import { formatBytes, LIST_CAP } from "@/lib/format";
import { destinationsFor } from "@/lib/storage";
import { fingerprint, formatWhen, loadWorkspace } from "@/lib/workspace";
import { RefreshWhileRunning, RunBackupButton, SnapshotsTable, StartDrillButton, type Integrity, type SnapshotRow } from "./BackupsClient";

const DAY_MS = 24 * 3600_000;

const DOING: Record<string, string> = { dump: "Dumping", encrypt: "Encrypting", upload: "Uploading" };

export default async function BackupsPage() {
  const { workspace } = await requireWorkspace();
  const now = new Date();
  const inThisWorkspace = { job: { project: { workspaceId: workspace.id } } };
  const [runs, restorable, drills30, kit, tools, ws, uploads, dests] = await Promise.all([
    prisma.backupRun.findMany({
      where: inThisWorkspace,
      orderBy: { startedAt: "desc" },
      take: LIST_CAP,
      select: {
        id: true,
        number: true,
        status: true,
        stage: true,
        startedAt: true,
        bytes: true,
        plaintextSha256: true,
        job: { select: { project: { select: { name: true } }, resource: { select: { name: true } } } },
        snapshots: { select: { target: true, status: true, error: true } },
        drills: { where: { target: "scratch" }, orderBy: { startedAt: "desc" }, take: 1, select: { status: true, startedAt: true } },
      },
    }),
    // Which of them have table counts to drill against, without loading the counts.
    prisma.backupRun.findMany({
      where: { ...inThisWorkspace, tables: { not: Prisma.DbNull } },
      orderBy: { startedAt: "desc" },
      take: LIST_CAP,
      select: { id: true },
    }),
    prisma.restoreDrill.findMany({
      where: { target: "scratch", run: inThisWorkspace, startedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) }, status: { not: "RUNNING" } },
      orderBy: { startedAt: "desc" },
      select: { status: true, startedAt: true },
    }),
    prisma.recoveryKit.findUnique({ where: { userId: workspace.ownerId } }),
    pgToolsVersion(),
    loadWorkspace(workspace.id),
    prisma.backupSnapshot.groupBy({
      by: ["target"],
      where: { status: "UPLOADED", ...inThisWorkspace },
      _count: true,
      _sum: { encryptedBytes: true },
    }),
    destinationsFor(workspace.id),
  ]);

  const columns = dests
    .filter((d) => d.driver || runs.some((r) => r.snapshots.some((s) => s.target === d.target)))
    .map((d) => ({ target: d.target, label: d.label }));

  const hasTables = new Set(restorable.map((r) => r.id));
  const rows: SnapshotRow[] = runs.map((r) => {
    const drill = r.drills[0];
    const integrity: Integrity =
      r.status === "RUNNING" ? "running"
      : r.status === "FAILED" ? "failed"
      : drill?.status === "RUNNING" ? "drilling"
      : drill?.status === "PASSED" ? "verified"
      : drill?.status === "FAILED" ? "drill-failed"
      : r.status === "PARTIAL" ? "partial"
      : "not-drilled";
    const uploaded = r.snapshots.filter((s) => s.status === "UPLOADED");
    return {
      runId: r.id,
      number: r.number,
      project: r.job.project.name,
      database: r.job.resource.name,
      at: formatWhen(r.startedAt, now),
      size: r.bytes ? formatBytes(r.bytes) : "—",
      sha: r.plaintextSha256 && fingerprint(r.plaintextSha256),
      shaFull: r.plaintextSha256,
      targets: Object.fromEntries(
        columns.map((c) => {
          const s = r.snapshots.find((x) => x.target === c.target);
          return [c.target, s ? { ok: s.status === "UPLOADED", error: s.error } : null];
        }),
      ),
      integrity,
      attention: integrity !== "verified" && integrity !== "running" && integrity !== "drilling",
      failed: r.status === "FAILED" || drill?.status === "FAILED",
      running: r.status === "RUNNING" || drill?.status === "RUNNING",
      step: r.status === "RUNNING" ? (DOING[r.stage ?? ""] ?? "Connecting") : null,
      drillable: uploaded.length > 0 && hasTables.has(r.id) && drill?.status !== "RUNNING",
      source: dests.find((d) => d.target === (uploaded.find((s) => s.target === "local") ?? uploaded[0])?.target)?.label ?? null,
    };
  });

  const passed = drills30.filter((d) => d.status === "PASSED").length;
  const stale = ws.projects.filter((p) => p.backups.stale);
  const lastFailed = ws.projects.filter((p) => !p.backups.stale && p.backups.last?.failed);
  const drillsFailed = drills30.length - passed;
  const anyRunning = rows.some((r) => r.running);
  // Closes work whose server is gone; the next refresh shows it.
  if (anyRunning) after(failInterrupted);
  const startedAt = runs.flatMap((r) => (r.status === "RUNNING" ? [r.startedAt] : r.drills[0]?.status === "RUNNING" ? [r.drills[0].startedAt] : []));
  const note = startedAt.map((d) => stillWorking(d, now)).find(Boolean) ?? "";

  return (
    <>
      <RefreshWhileRunning running={anyRunning} />
      <PageHeader
        title={
          !rows.length ? "No backups yet"
          : stale.length ? `${plural(stale.length, "project")} ${stale.length === 1 ? "needs" : "need"} a backup`
          : lastFailed.length === 1 ? `The last backup of ${lastFailed[0]!.name} had problems`
          : lastFailed.length ? `The last backups of ${lastFailed.length} projects had problems`
          : "Backups are up to date"
        }
        subtitle={
          <>
            Encrypted on this server with AES-256-GCM before upload. Nothing is scheduled yet: a backup starts when you press Run backup now.
            <br />
            {drills30.length === 0 ? (
              drillDatabaseUrl() ? "No restore drills in the last 30 days." : <>To run restore drills, set <code className="dt-code">BACKUP_DRILL_DATABASE_URL</code>.</>
            ) : drillsFailed ? (
              <span className="c-danger">{drillsFailed} of {plural(drills30.length, "restore drill")} failed in the last 30 days.</span>
            ) : (
              `${drills30.length === 1 ? "The only restore drill" : `All ${drills30.length} restore drills`} in the last 30 days passed, the last ${formatWhen(drills30[0]!.startedAt, now)}.`
            )}
          </>
        }
        actions={
          <>
            <StartDrillButton run={rows.find((r) => r.drillable) ?? null} />
            <RunBackupButton label="Run backup now" />
          </>
        }
      />

      {!tools ? (
        <Alert
          tone="danger"
          title="pg_dump isn't installed on this server"
          body={<>Backups and drills need the PostgreSQL 18 client tools. Install them, or set <code className="dt-code">PG_BIN_DIR</code> to their folder.</>}
        />
      ) : !kit?.confirmedAt && (
        <Alert
          tone="lock"
          title="Save your Recovery Kit"
          body={
            kit
              ? "Your kit isn't confirmed yet. Until it is, you can't be sure you can open backups without your account."
              : "Backups are locked with the app's key only. A kit lets you open them with 24 words, even without your account."
          }
          action={<Link className="dt-btn dt-btn-sm" href="/backups/recovery-kit">{kit ? "Confirm kit" : "Create kit"}</Link>}
        />
      )}
      {stale.length > 0 && (
        <StripList label="Projects that need a backup" columns="minmax(0, 1fr) minmax(0, 2fr) 104px" narrow="minmax(0, 1fr)">
          {stale.map((p) => (
            <Strip key={p.slug} tone="danger-soft">
              <span className="strip-name">{p.name}</span>
              <span>
                {p.backups.lastGood ? `No backup since ${formatWhen(p.backups.lastGood, now)}.` : "No successful backup yet."}{" "}
                {p.backups.last?.failed ? "Its last run failed." : "Nothing reached a destination in the last 48 hours."}
              </span>
              {p.backups.runs[0] ? <span><Link className="dt-btn dt-btn-sm" href={`/backups/runs/${p.backups.runs[0].id}`}>View run</Link></span> : <span />}
            </Strip>
          ))}
        </StripList>
      )}

      <SnapshotsTable rows={rows} columns={columns} note={note} />

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Where backups go</h2>
        <StripList label="Destinations" columns="minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr) 88px" narrow="minmax(0, 1fr)">
          {/* A folder is only ever the server's: with your own storage it isn't an option to show. */}
          {dests.filter((d) => d.target !== "local" || d.driver).map((d) => {
            const stats = uploads.find((u) => u.target === d.target);
            return (
              <Strip key={d.target}>
                <span className="strip-name">{d.label}</span>
                {d.driver ? (
                  <code className="t-codesm c-muted ui-truncate" title={d.location ?? undefined}>{d.location ?? "—"}</code>
                ) : (
                  <span className="c-muted">
                    {d.setup === "Connect it in Settings › Storage" ? <Link href="/settings/storage">Connect it in Settings › Storage</Link> : d.setup}
                  </span>
                )}
                <span className="c-muted">{d.driver && `${plural(stats?._count ?? 0, "snapshot")}, ${formatBytes(stats?._sum.encryptedBytes ?? 0)}`}</span>
                <Badge tone={d.driver ? "ok" : "neutral"}>{d.driver ? "Connected" : "Not set up"}</Badge>
              </Strip>
            );
          })}
        </StripList>
      </section>
    </>
  );
}
