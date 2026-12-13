import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Panel } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import { destinations } from "@/lib/backups";
import prisma from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { fingerprint, formatWhen } from "@/lib/workspace";
import { RefreshWhileRunning, RunBackupButton } from "../../BackupsClient";

const STEPS = ["connect", "dump", "gzip", "AES-256-GCM", "SHA-256"];
/** The pipeline step each failure stage stops at. */
const FAILED_AT: Record<string, number> = { tools: 0, connect: 0, dump: 1, encrypt: 3 };

export default async function BackupRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { workspace } = await requireWorkspace();
  const run = await prisma.backupRun.findFirst({
    where: { id, job: { project: { workspaceId: workspace.id } } },
    include: {
      job: { include: { project: { select: { name: true, slug: true } }, resource: { select: { name: true, provider: true } } } },
      snapshots: true,
      drills: { orderBy: { startedAt: "desc" } },
    },
  });
  if (!run) notFound();

  const now = new Date();
  const labels = Object.fromEntries(destinations().map((d) => [d.target, d.label]));
  const { project, resource } = run.job;
  const running = run.status === "RUNNING";
  const failedUploads = run.snapshots.filter((s) => s.status === "FAILED");
  const stopAt = run.status === "FAILED" && run.stage !== "upload" ? (FAILED_AT[run.stage ?? "connect"] ?? 0) : null;

  const what =
    running ? "This backup is still running."
    : run.status === "OK" ? "The dump was encrypted on this server and every destination accepted it."
    : run.stage === "upload" && run.status === "PARTIAL" ? `The dump was encrypted, but ${failedUploads.map((s) => labels[s.target] ?? s.target).join(" and ")} didn't accept it. The other copies are fine and stay restorable.`
    : run.stage === "upload" ? "The dump was encrypted, but no destination accepted it. You have no copy from this run; earlier good backups stay restorable."
    : run.stage === "tools" ? "pg_dump isn't installed on this server, so nothing was dumped."
    : run.stage === "dump" ? "Dev Tower connected, but pg_dump failed, so nothing was uploaded."
    : "Dev Tower couldn't connect to the database, so nothing was dumped.";

  const checks: { title: string; help: string; href?: string; cta?: string }[] =
    run.stage === "tools" ? [
      { title: "Install the PostgreSQL 18 client tools", help: "winget install --id PostgreSQL.PostgreSQL.18 -e, then restart the dev server." },
      { title: "Or point Dev Tower at them", help: "Set PG_BIN_DIR in apps/web/.env to the folder with pg_dump and pg_restore." },
    ]
    : run.stage === "connect" ? [
      { title: "Is the database paused?", help: `${resource.provider === "supabase" ? "Supabase" : "Neon"} pauses idle free projects. Wake it in the provider's dashboard.` },
      { title: "Did the password change?", help: "Compare DATABASE_URL across environments; a rotated password breaks the stored URL.", href: `/projects/${project.slug}#env`, cta: "Env matrix" },
      { title: "Is the IP allowed?", help: "If the database restricts IPs, allow this server's address." },
    ]
    : run.stage === "dump" ? [
      { title: "Is pg_dump new enough?", help: "pg_dump must be the same major version as the server or newer." },
      { title: "Can the role read every table?", help: "pg_dump stops at the first table it can't read." },
    ]
    : run.stage === "upload" ? [
      { title: "Check the destination", help: "Keys or folders for each destination live in apps/web/.env." },
      { title: "Retry", help: "Runs a fresh dump and uploads it again." },
    ]
    : [];

  return (
    <>
      <RefreshWhileRunning running={running || run.drills.some((d) => d.status === "RUNNING")} />
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 4 }}>
          <Link href="/backups" className="t-sm">← Backups</Link>
          <div className="ui-row">
            <h1 className="t-title">Backup run #{run.number}</h1>
            <Badge tone={running ? "beacon" : run.status === "OK" ? "ok" : run.status === "PARTIAL" ? "warn" : "danger"}>{run.status}</Badge>
          </div>
          <span className="t-sm c-muted">
            <code className="dt-code">{project.name}</code> · {resource.name} · {formatWhen(run.startedAt, now)}
            {run.bytes ? ` · ${formatBytes(run.bytes)}` : ""}
          </span>
        </div>
        {!running && <RunBackupButton jobId={run.jobId} label="Retry now" primary={run.status !== "OK"} />}
      </div>

      <Panel>
        <div className="dt-run" style={{ border: 0 }}>
          <div className="dt-pipeline">
            {STEPS.map((step, i) => (
              <span key={step} className="ui-row" style={{ gap: "var(--space-1)" }}>
                <span className={running ? "dt-pipe" : stopAt === null || i < stopAt ? "dt-pipe is-done" : i === stopAt ? "dt-pipe is-failed" : "dt-pipe"}>
                  {step}
                  {stopAt === i && <span className="ui-sr-only"> failed</span>}
                </span>
                {(i < STEPS.length - 1 || run.snapshots.length > 0) && <span className="dt-pipe-sep" aria-hidden>→</span>}
              </span>
            ))}
            {run.snapshots.map((s) => (
              <span key={s.id} className={s.status === "FAILED" ? "dt-pipe is-failed" : "dt-pipe is-done"} title={s.error ?? undefined}>
                {labels[s.target] ?? s.target}
                {s.status === "FAILED" && " ✕"}
              </span>
            ))}
          </div>
          {run.plaintextSha256 && (
            <div className="dt-run-meta">
              <span>sha256:{fingerprint(run.plaintextSha256)}</span>
              {run.kitId ? <span>locked to {run.kitId}</span> : <span>app key only · no Recovery Kit</span>}
            </div>
          )}
        </div>
      </Panel>

      <div className="ui-grid2">
        <Panel title="What happened">
          <div className="ui-col" style={{ padding: 16, gap: 12 }}>
            <p className="t-body" style={{ margin: 0 }}>{what}</p>
            {run.error && <p className="t-sm c-danger" style={{ margin: 0 }}>{run.error}</p>}
            {run.log && <pre className="dt-term" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{run.log}</pre>}
            <span className="t-sm c-muted">Secrets in the log are redacted before they&apos;re stored or shown.</span>
          </div>
        </Panel>
        {checks.length > 0 ? (
          <Panel title={run.stage === "connect" ? "Most likely causes" : "Fix it, then retry"}>
            <ol className="ui-col" style={{ padding: "8px 16px 16px", gap: 0, margin: 0, listStyle: "none" }}>
              {checks.map((c, i) => (
                <li key={c.title} className="ui-row" style={{ padding: "12px 0", borderBottom: "1px solid var(--line)", alignItems: "start", gap: 12 }}>
                  <span className="dt-step-mark" style={{ flex: "none" }}>{i + 1}</span>
                  <span className="ui-col" style={{ gap: 2, flex: 1 }}>
                    <span className="t-sub">{c.title}</span>
                    <span className="t-sm c-muted">{c.help}</span>
                  </span>
                  {c.href && <Link className="dt-btn dt-btn-sm" href={c.href}>{c.cta}</Link>}
                </li>
              ))}
            </ol>
          </Panel>
        ) : (
          <Panel title="Restores">
            {run.drills.length === 0 ? (
              <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
                Not drilled yet. A backup counts as good only after a drill restores it and the row counts match.
              </p>
            ) : (
              <table className="ui-table">
                <tbody>
                  {run.drills.map((d) => (
                    <tr key={d.id}>
                      <td className="t-codesm c-muted">{formatWhen(d.startedAt, now)}</td>
                      <td>
                        <Badge tone={d.status === "PASSED" ? "ok" : d.status === "RUNNING" ? "vault" : "danger"}>{d.status}</Badge>
                      </td>
                      <td>
                        <Badge tone={d.target === "production" ? "danger" : "plain"}>{d.target === "production" ? "PRODUCTION" : "DRILL"}</Badge>
                      </td>
                      <td className="t-sm">
                        {d.status === "PASSED"
                          ? `${d.tables} tables · ${d.rows?.toLocaleString("en-US")} rows · counts match`
                          : d.status === "RUNNING"
                            ? d.target === "production" ? "Backing up the current data, then restoring production…" : "Restoring into a scratch database…"
                            : d.error}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
