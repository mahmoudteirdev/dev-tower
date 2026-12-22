import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Alert, Badge, type BadgeTone } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import { drillDatabaseUrl, pgToolsVersion } from "@/lib/backups";
import prisma from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { destinationsFor } from "@/lib/storage";
import { fingerprint, formatWhen, loadWorkspace } from "@/lib/workspace";
import { RefreshWhileRunning, RunBackupButton, SnapshotsTable, StartDrillButton, type SnapshotRow } from "./BackupsClient";

const DAY_MS = 24 * 3600_000;

export default async function BackupsPage() {
  const { workspace } = await requireWorkspace();
  const now = new Date();
  const [runs, drills30, kit, tools, ws, uploads, dests] = await Promise.all([
    prisma.backupRun.findMany({
      where: { job: { project: { workspaceId: workspace.id } } },
      orderBy: { startedAt: "desc" },
      take: 50,
      include: {
        job: { include: { project: { select: { name: true } }, resource: { select: { name: true } } } },
        snapshots: true,
        drills: { where: { target: "scratch" }, orderBy: { startedAt: "desc" }, take: 1 },
      },
    }),
    prisma.restoreDrill.findMany({
      where: { target: "scratch", run: { job: { project: { workspaceId: workspace.id } } }, startedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) }, status: { not: "RUNNING" } },
      orderBy: { startedAt: "desc" },
    }),
    prisma.recoveryKit.findUnique({ where: { userId: workspace.ownerId } }),
    pgToolsVersion(),
    loadWorkspace(workspace.id),
    prisma.backupSnapshot.groupBy({
      by: ["target"],
      where: { status: "UPLOADED", job: { project: { workspaceId: workspace.id } } },
      _count: true,
      _sum: { encryptedBytes: true },
    }),
    destinationsFor(workspace.id),
  ]);

  const columns = dests
    .filter((d) => d.driver || runs.some((r) => r.snapshots.some((s) => s.target === d.target)))
    .map((d) => ({ target: d.target, label: d.label }));

  const rows: SnapshotRow[] = runs.map((r) => {
    const drill = r.drills[0];
    const integrity: { label: string; tone: BadgeTone } =
      r.status === "RUNNING" ? { label: "RUNNING", tone: "beacon" }
      : r.status === "FAILED" ? { label: "FAILED", tone: "danger" }
      : drill?.status === "RUNNING" ? { label: "DRILLING", tone: "vault" }
      : drill?.status === "PASSED" ? { label: "VERIFIED", tone: "ok" }
      : drill?.status === "FAILED" ? { label: "DRILL FAILED", tone: "danger" }
      : r.status === "PARTIAL" ? { label: "PARTIAL", tone: "warn" }
      : { label: "UNVERIFIED", tone: "plain" };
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
      attention: integrity.label !== "VERIFIED" && integrity.label !== "RUNNING" && integrity.label !== "DRILLING",
      failed: r.status === "FAILED" || drill?.status === "FAILED",
      running: r.status === "RUNNING" || drill?.status === "RUNNING",
      drillable: uploaded.length > 0 && !!r.tables && drill?.status !== "RUNNING",
      source: dests.find((d) => d.target === (uploaded.find((s) => s.target === "local") ?? uploaded[0])?.target)?.label ?? null,
    };
  });

  const passed = drills30.filter((d) => d.status === "PASSED").length;
  const stale = ws.projects.filter((p) => p.backups.stale);
  const anyRunning = rows.some((r) => r.running);

  return (
    <>
      <RefreshWhileRunning running={anyRunning} />
      <PageHeader
        title="Backup & recovery"
        subtitle="Encrypted locally with AES-256-GCM before upload · no schedule yet: runs start when you press Run backup now"
        actions={
          <>
            <StartDrillButton run={rows.find((r) => r.drillable) ?? null} />
            <RunBackupButton label="Run backup now" />
          </>
        }
      />

      {!tools && (
        <Alert
          tone="danger"
          title="pg_dump isn't installed on this server"
          body={<>Backups and drills need the PostgreSQL 18 client tools. Install them, or set <code className="dt-code">PG_BIN_DIR</code> to their folder.</>}
        />
      )}
      {!kit?.confirmedAt && (
        <Alert
          tone="vault"
          title="Save your Recovery Kit"
          body={
            kit
              ? "Your kit isn't confirmed yet. Until it is, you can't be sure you can open backups without your account."
              : "Backups are locked with the app's key only. A kit lets you open them with 24 words, even without your account."
          }
          action={<Link className="dt-btn dt-btn-sm" href="/backups/recovery-kit">{kit ? "Confirm kit" : "Create kit"}</Link>}
        />
      )}
      {stale.map((p) => (
        <Alert
          key={p.slug}
          tone="danger"
          title={p.backups.lastGood ? `${p.name} hasn't backed up since ${formatWhen(p.backups.lastGood, now)}` : `${p.name} has no successful backup yet`}
          body={p.backups.last?.failed ? "Its last run failed." : "No backup reached a destination in the last 48 hours."}
          action={p.backups.runs[0] && <Link className="dt-btn dt-btn-sm" href={`/backups/runs/${p.backups.runs[0].id}`}>View run</Link>}
        />
      ))}

      <div className="ui-kpis">
        {/* A folder is only ever the server's: with your own storage it isn't an option to show. */}
        {dests.filter((d) => d.target !== "local" || d.driver).map((d) => {
          const stats = uploads.find((u) => u.target === d.target);
          return (
            <div key={d.target} className="ui-kpi">
              <div className="ui-row">
                <span className="t-sub">{d.label}</span>
                <span style={{ marginLeft: "auto" }}>
                  <Badge tone={d.driver ? "ok" : "plain"}>{d.driver ? "CONNECTED" : "NOT SET UP"}</Badge>
                </span>
              </div>
              <code className="t-codesm c-muted ui-truncate" title={d.location ?? undefined}>{d.location ?? "—"}</code>
              <span className="t-sm c-muted">
                {d.driver
                  ? `${stats?._count ?? 0} ${stats?._count === 1 ? "snapshot" : "snapshots"} · ${formatBytes(stats?._sum.encryptedBytes ?? 0)}`
                  : d.setup === "Connect it in Settings › Storage" ? <Link href="/settings/storage">Connect it in Settings › Storage</Link> : d.setup}
              </span>
            </div>
          );
        })}
        <div className="ui-kpi">
          <span className="t-label c-muted">Restore drills · 30 d</span>
          <span className="t-metric">{drills30.length ? `${passed} / ${drills30.length}` : "0"}</span>
          <span className={drills30.length && passed < drills30.length ? "t-sm c-danger" : "t-sm c-muted"}>
            {drills30.length === 0
              ? drillDatabaseUrl() ? "No drills yet" : "Set BACKUP_DRILL_DATABASE_URL"
              : passed === drills30.length ? `All passed · last ${formatWhen(drills30[0]!.startedAt, now)}`
              : `${drills30.length - passed} failed`}
          </span>
        </div>
      </div>

      <SnapshotsTable rows={rows} columns={columns} />
    </>
  );
}
