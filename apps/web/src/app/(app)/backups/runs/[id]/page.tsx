import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Badge, Strip, StripList } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import { describeRun, failInterrupted, stillWorking } from "@/lib/backups";
import { serverDestinations } from "@/lib/storage";
import prisma from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { fingerprint, formatWhen } from "@/lib/workspace";
import { RefreshWhileRunning, RunBackupButton } from "../../BackupsClient";

const STEPS = ["Connect", "Dump", "Encrypt", "Upload"];
const OUTCOME: Record<string, string> = { RUNNING: "is running", OK: "worked", PARTIAL: "missed a destination", FAILED: "failed" };
/** The step each stage belongs to; a run that just started has none yet. */
const STEP_OF: Record<string, number> = { tools: 0, connect: 0, dump: 1, encrypt: 2, upload: 3 };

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
  const labels = Object.fromEntries(serverDestinations().map((d) => [d.target, d.label]));
  const { project, resource } = run.job;
  const running = run.status === "RUNNING";
  const working = running || run.drills.some((d) => d.status === "RUNNING");
  // Closes work whose server is gone; the next refresh shows it.
  if (working) after(failInterrupted);
  const failedUploads = run.snapshots.filter((s) => s.status === "FAILED");
  /** The step it's on, or stopped at; past the last one when it worked. */
  const at = run.status === "OK" ? STEPS.length : (STEP_OF[run.stage ?? "connect"] ?? 0);

  /** Nobody knows how far an interrupted run got, and an unstarted one never began. */
  const noDetails = run.stage === "interrupted" || run.stage === "unstarted";
  const what = describeRun(run, failedUploads.map((s) => labels[s.target] ?? s.target));

  const checks: { title: string; help: string; href?: string; cta?: string }[] =
    running ? []
    : run.stage === "tools" ? [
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
      <RefreshWhileRunning running={working} />
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 4 }}>
          <Link href="/backups" className="t-sm">← Backups</Link>
          <h1 className="t-title">Backup #{run.number} of {project.name} {OUTCOME[run.status]}</h1>
          <p className="t-body" role="status" style={{ margin: 0, maxWidth: "68ch" }}>{what}</p>
        </div>
        {!running && <RunBackupButton jobId={run.jobId} label="Retry now" primary={run.status !== "OK"} />}
      </div>

      <dl className="ui-dl t-body">
        <dt>Database</dt>
        <dd>{resource.name}</dd>
        <dt>Started</dt>
        <dd>{formatWhen(run.startedAt, now)}</dd>
        {run.bytes && <><dt>Size</dt><dd>{formatBytes(run.bytes)}</dd></>}
        {run.plaintextSha256 && (
          <>
            <dt>SHA-256</dt>
            <dd><code className="t-codesm">{fingerprint(run.plaintextSha256)}</code></dd>
            <dt>Opens with</dt>
            <dd>{run.kitId ? `The app's key or Recovery Kit ${run.kitId}` : "The app's key only, no Recovery Kit"}</dd>
          </>
        )}
        {!noDetails && <><dt>Steps</dt>
        <dd>
          <ol className="dt-pipeline" style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {STEPS.map((step, i) => {
              const state = i < at ? "done" : i > at ? "ahead" : running ? "now" : "failed";
              return (
                <li key={step} className={`dt-pipe is-${state}`} aria-current={state === "now" ? "step" : undefined}>
                  {step}
                  {state === "failed" ? (run.status === "PARTIAL" ? " partly failed" : " failed")
                    : <span className="ui-sr-only">{state === "done" ? " done" : state === "now" ? " running" : " not reached"}</span>}
                </li>
              );
            })}
          </ol>
        </dd></>}
      </dl>

      {run.snapshots.length > 0 && (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Copies</h2>
          <StripList label="Copies" columns="minmax(0, 1fr) minmax(0, 3fr)" narrow="minmax(0, 1fr)">
            {run.snapshots.map((s) => (
              <Strip key={s.id} tone={s.status === "FAILED" ? "danger-soft" : undefined}>
                <span className="strip-name">{labels[s.target] ?? s.target}</span>
                {s.status === "FAILED" ? <span>Upload failed{s.error ? `: ${s.error}` : ""}</span> : <Badge tone="ok">Uploaded</Badge>}
              </Strip>
            ))}
          </StripList>
        </section>
      )}

      {checks.length > 0 ? (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">{run.stage === "connect" ? "Most likely causes" : "Fix it, then retry"}</h2>
          <StripList label="What to check" columns="minmax(0, 1fr) minmax(0, 2fr) 104px" narrow="minmax(0, 1fr)">
            {checks.map((c) => (
              <Strip key={c.title}>
                <span className="t-sub">{c.title}</span>
                <span className="c-muted">{c.help}</span>
                {c.href ? <span><Link className="dt-btn dt-btn-sm" href={c.href}>{c.cta}</Link></span> : <span />}
              </Strip>
            ))}
          </StripList>
        </section>
      ) : !noDetails && (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Restores</h2>
          {run.drills.length === 0 ? (
            <p className="t-body c-muted" style={{ margin: 0, maxWidth: "68ch" }}>
              Not drilled yet. A backup counts as good only after a drill restores it and the row counts match.
            </p>
          ) : (
            <StripList label="Restores" columns="minmax(0, 1fr) minmax(0, 1fr) 80px minmax(0, 2fr)" narrow="minmax(0, 1fr)">
              {run.drills.map((d) => (
                <Strip key={d.id} tone={d.status === "FAILED" ? "danger-soft" : undefined}>
                  <span className="strip-name">{d.target === "production" ? "Production restore" : "Restore drill"}</span>
                  <span className="c-muted">{formatWhen(d.startedAt, now)}</span>
                  <Badge tone={d.status === "PASSED" ? "ok" : d.status === "RUNNING" ? "neutral" : "danger"}>{d.status === "PASSED" ? "Passed" : d.status === "RUNNING" ? "Running" : "Failed"}</Badge>
                  <span>
                    {d.status === "PASSED"
                      ? `${d.tables} tables, ${d.rows?.toLocaleString("en-US")} rows, counts match`
                      : d.status === "RUNNING"
                        ? `${d.target === "production" ? "Backing up the current data, then restoring production…" : "Restoring into a scratch database…"} ${stillWorking(d.startedAt, now)}`
                        : d.error}
                  </span>
                </Strip>
              ))}
            </StripList>
          )}
        </section>
      )}

      {!noDetails && (run.error || run.log) && (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Log</h2>
          {run.error && <p className="t-body c-danger" style={{ margin: 0, overflowWrap: "anywhere" }}>{run.error}</p>}
          {run.log && <pre className="dt-term" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{run.log}</pre>}
          <span className="t-sm c-muted">Secrets in the log are redacted before they&apos;re stored or shown.</span>
        </section>
      )}
    </>
  );
}
